import { StaffIdentityContext } from './staffIdentity';
import { forgetPlace, isWorkPath, placeAfterSignIn, rememberPlace } from '../core/returnPlace';
import { canonicalStaffPath } from '../core/staffRoutes';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { IamApi } from '../api/iam';
import { HttpTransport, ApiError } from '../core/http';
import { createClients, noClients, type ClientSet } from './clients';
import type { Me } from '../core/types';
import { canonical } from '../core/validation';
import { config, configIssue } from './config';
import { createAuthDriver, type AuthDriver } from './driver';
import type { DemoTransport } from '../demo/transport';
import { navigate } from '../ui/navigation';
interface SessionValue extends ClientSet {
    me: Me | null;
    busy: boolean;
    error: unknown;
    demo: boolean;
    epoch: number;
    signIn: (email?: string, password?: string) => Promise<void>;
    changeProvisionalPassword: (email: string, locale: string) => Promise<void>;
    logout: () => Promise<void>;
    refresh: () => Promise<void>;
    switchPersona: (persona: 'a' | 'b' | 'agent') => Promise<void>;
    resetDemo: () => Promise<void>;
}
const Context = createContext<SessionValue | null>(null);
export function useSession(): SessionValue {
    const value = useContext(Context);
    if (!value)
        throw new Error('SessionProvider requis');
    return value;
}
export function SessionProvider({ children, enabled = true }: {
    children: React.ReactNode;
    enabled?: boolean;
}) {
    const [me, setMe] = useState<Me | null>(null);
    const [clients, setClients] = useState<ClientSet>(noClients);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<unknown>(null);
    const [epoch, setEpoch] = useState(0);
    const driver = useRef<AuthDriver | null>(null);
    const client = useRef<IamApi | null>(null);
    const http = useRef<HttpTransport | null>(null);
    const mock = useRef<DemoTransport | null>(null);
    const current = useRef<Me | null>(null);
    const generation = useRef(0);
    const initializing = useRef<Promise<void> | null>(null);
    const refreshInFlight = useRef<Promise<void> | null>(null);
    const setIdentity = (value: Me | null) => {
        if (canonical(current.current) !== canonical(value)) {
            setEpoch(x => x + 1);
            current.current = value;
            setMe(value);
        }
    };
    const expire = () => { rememberPlace(location.pathname + location.search, current.current?.user.id ?? null); generation.current++; http.current?.abortAll(); setIdentity(null); setError(new ApiError(401, 'SESSION_EXPIRED', 'Votre session a expiré. Reconnectez-vous.')); navigate('/connexion'); };
    const refresh = useCallback(async () => {
        if (refreshInFlight.current)
            return refreshInFlight.current;
        const gen = generation.current;
        const task = (async () => {
            if (!client.current)
                return;
            try {
                const identity = await client.current.me();
                if (gen !== generation.current)
                    return;
                setIdentity(identity);
                setError(null);
            }
            catch (e) {
                if (gen !== generation.current)
                    return;
                setIdentity(null);
                setError(e);
            }
        })();
        refreshInFlight.current = task;
        try {
            await task;
        }
        finally {
            refreshInFlight.current = null;
        }
    }, []);
    const initialize = async () => {
        if (initializing.current)
            return initializing.current;
        initializing.current = (async () => {
            const d = await createAuthDriver();
            driver.current = d;
            http.current = new HttpTransport(config.apiBase, () => d.accessToken(), expire);
            const created = createClients(http.current);
            client.current = created.api;
            setClients(created);
            const active = await d.initialize();
            if (active)
                await refresh();
        })();
        try {
            await initializing.current;
        }
        catch (e) {
            initializing.current = null;
            throw e;
        }
    };
    useEffect(() => {
        if (!enabled || config.demo || configIssue())
            return;
        let alive = true;
        setBusy(true);
        initialize().catch(() => {
            if (alive)
                setError(new Error('La connexion n’a pas abouti. Réessayez ; si cela continue, contactez l’assistance.'));
        }).finally(() => {
            if (alive)
                setBusy(false);
        });
        return () => { alive = false; };
    }, [enabled]);
    useEffect(() => {
        if (!enabled || !me || config.demo)
            return;
        const t = setInterval(() => { if (document.visibilityState !== 'hidden') void refresh(); }, 60000);
        const focus = () => {
            if (document.visibilityState === 'visible')
                void refresh();
        };
        window.addEventListener('focus', focus);
        document.addEventListener('visibilitychange', focus);
        return () => { clearInterval(t); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus); };
    }, [enabled, !!me, refresh]);
    const switchPersona = async (persona: 'a' | 'b' | 'agent') => {
        if (!config.demo)
            return;
        generation.current++;
        setIdentity(null);
        if (!mock.current) {
            const { DemoTransport } = await import('../demo/transport');
            mock.current = new DemoTransport();
        }
        mock.current.persona = persona;
        client.current = new IamApi(mock.current);
        setClients(previous => ({ ...previous, api: client.current }));
        await refresh();
        navigate('/app');
    };
    const signIn = async (email?: string, password?: string) => {
        // une page ouverte sans être connecté (lien, favori) : on y revient ; la connexion par redirection quitte l'application, d'où la mémoire de l'onglet
        rememberPlace(location.pathname + location.search);
        setBusy(true);
        setError(null);
        try {
            if (config.demo) {
                await switchPersona('a');
                return;
            }
            await initialize();
            await driver.current!.signIn(email, password);
            if (config.authMode === 'supabase' || config.formLogin) {
                await refresh();
                if (current.current) {
                    // déjà sur une page de travail (lien ouvert sans être connecté) : on y reste ; sinon, la page quittée
                    const here = canonicalStaffPath(location.pathname + location.search);
                    navigate(isWorkPath(here) ? here : placeAfterSignIn(current.current.user.id));
                    forgetPlace();
                }
            }
        }
        catch (e) {
            setError(e);
            throw e;
        }
        finally {
            setBusy(false);
        }
    };
    const changeProvisionalPassword = async (email: string, locale: string) => {
        setBusy(true);
        setError(null);
        try {
            await initialize();
            await driver.current!.changeProvisionalPassword!(email, locale);
        }
        catch {
            setError(new Error('La connexion n’a pas abouti. Réessayez ; si cela continue, contactez l’assistance.'));
        }
        finally {
            setBusy(false);
        }
    };
    const logout = async () => {
        forgetPlace();
        generation.current++;
        http.current?.abortAll();
        setIdentity(null);
        setError(null);
        navigate('/connexion');
        try {
            await driver.current?.signOut();
        }
        catch (e) {
            setError(e);
        }
    };
    return <StaffIdentityContext.Provider value={me}><Context.Provider value={{ me, ...clients, busy, error, demo: config.demo, epoch, signIn, changeProvisionalPassword, logout, refresh, switchPersona, resetDemo: async () => { mock.current = null; await switchPersona('a'); } }}>{children}</Context.Provider></StaffIdentityContext.Provider>;
}
