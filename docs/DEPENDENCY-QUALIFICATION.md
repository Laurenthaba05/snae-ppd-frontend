# Dépendances de qualification — 2 novembre 2026

Utiliser Node 24.21.0 et npm 11.19.0, puis `npm ci`, `npm run audit:dependencies` et `npm run check`. Le build connecté exige une configuration publique d’identité. La CI utilise une origine synthétique `https://identity.example.invalid` : ce bundle valide la compilation, pas une connexion ni un déploiement.

Deux dépendances transitives des outils sont épinglées via `overrides` :

* `minimatch` 11.0.10 (16 décembre 2026 ; 11.0.8 le 15, 11.0.1 auparavant), correctifs de l’amplification des motifs puis des avis GHSA-cf2h-pxjq-68xw et GHSA-c859-jr93-m5j4, qui touchent les versions 7.4.0 à 11.0.7 et faisaient échouer le contrôle d’avis de la CI à chaque envoi depuis le 1er décembre. ESLint et typescript-eslint déclaraient encore la branche 10 ; l’exception de version majeure est limitée à cet outil et doit être réexaminée quand ces projets adoptent le correctif. Vérifier le lint complet après toute modification.
* `undici` 8.12.2, correctifs du client HTTP utilisé par jsdom. Vérifier toute la suite d’interface.

Avis des mainteneurs : [minimatch](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249), [undici](https://github.com/nodejs/undici/security/advisories/GHSA-2m5v-pch6-74hx). Les versions précédentes étaient 10.2.6 et 8.11.2 (minimatch) ; undici : 8.11.2. Aucun `npm audit fix --force` ni retour à une ancienne version d’ESLint n’est nécessaire.

Le 16 décembre 2026, `semver` est passé à 6.3.2 (sous `@babel/core`) et 7.8.6 (sous typescript-eslint) par `npm audit fix --package-lock-only` : l’avis GHSA-rfgr-cjwv-66j6 (lenteur d’analyse des plages, gravité modérée) a été publié la veille au soir et faisait échouer la CI.

**Attendu : cette étape échoue chaque fois qu’un avis modéré ou plus est publié sur une dépendance, sans que le code ait changé.** Lancer `npm run audit:dependencies`, puis `npm audit fix --package-lock-only --ignore-scripts` pour mettre à jour le seul fichier de verrouillage ; n’ajouter une règle `overrides` que si aucune version corrigée n’est compatible.

Le 22 décembre 2026, deux avis ont de nouveau fait échouer la CI sans que le code ait changé : `vite` 8.3.0 à 8.3.6 (GHSA-p4f5-76q4-ffq7, gravité critique : exécution de code à distance par le serveur de développement exposé au réseau) et `parse5` 7.0.0 à 8.1.0 (GHSA-wp8c-jm64-5g84, gravité haute : déni de service, sous `jsdom`). `vite` est passé de 8.3.5 à 8.4.5 (version exacte ; `rolldown` passe de 1.2.15 à 1.5.1 avec lui, et `vitest` 5.0.3 l'accepte) et `parse5` à 8.1.1 par `npm update parse5` (`jsdom` 30.1.1 accepte `^8.0.1`). Le serveur de développement n'est à lancer que sur un poste de confiance ; le correctif ne vaut que dans un `node_modules` réinstallé (`npm ci`).

Le contrôle CI refuse désormais les alertes modérées et supérieures. Un audit npm sans alerte ne constitue pas un audit de sécurité exhaustif.
