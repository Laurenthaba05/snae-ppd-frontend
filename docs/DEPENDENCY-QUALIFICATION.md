# Dépendances de qualification — 2 novembre 2026

Utiliser Node 24.21.0 et npm 11.19.0, puis `npm ci`, `npm run audit:dependencies` et `npm run check`. Le build connecté exige une configuration publique d’identité. La CI utilise une origine synthétique `https://identity.example.invalid` : ce bundle valide la compilation, pas une connexion ni un déploiement.

Deux dépendances transitives des outils sont épinglées via `overrides` :

* `minimatch` 11.0.10 (16 décembre 2026 ; 11.0.8 le 15, 11.0.1 auparavant), correctifs de l’amplification des motifs puis des avis GHSA-cf2h-pxjq-68xw et GHSA-c859-jr93-m5j4, qui touchent les versions 7.4.0 à 11.0.7 et faisaient échouer le contrôle d’avis de la CI à chaque envoi depuis le 1er décembre. ESLint et typescript-eslint déclaraient encore la branche 10 ; l’exception de version majeure est limitée à cet outil et doit être réexaminée quand ces projets adoptent le correctif. Vérifier le lint complet après toute modification.
* `undici` 8.12.2, correctifs du client HTTP utilisé par jsdom. Vérifier toute la suite d’interface.

Avis des mainteneurs : [minimatch](https://github.com/isaacs/minimatch/security/advisories/GHSA-g3hv-75wg-m249), [undici](https://github.com/nodejs/undici/security/advisories/GHSA-2m5v-pch6-74hx). Les versions précédentes étaient 10.2.6 et 8.11.2 (minimatch) ; undici : 8.11.2. Aucun `npm audit fix --force` ni retour à une ancienne version d’ESLint n’est nécessaire.

Le 16 décembre 2026, `semver` est passé à 6.3.2 (sous `@babel/core`) et 7.8.6 (sous typescript-eslint) par `npm audit fix --package-lock-only` : l’avis GHSA-rfgr-cjwv-66j6 (lenteur d’analyse des plages, gravité modérée) a été publié la veille au soir et faisait échouer la CI.

**Attendu : cette étape échoue chaque fois qu’un avis modéré ou plus est publié sur une dépendance, sans que le code ait changé.** Lancer `npm run audit:dependencies`, puis `npm audit fix --package-lock-only --ignore-scripts` pour mettre à jour le seul fichier de verrouillage ; n’ajouter une règle `overrides` que si aucune version corrigée n’est compatible.

Le contrôle CI refuse désormais les alertes modérées et supérieures. Un audit npm sans alerte ne constitue pas un audit de sécurité exhaustif.
