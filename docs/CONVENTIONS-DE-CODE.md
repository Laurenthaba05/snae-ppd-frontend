# Conventions de code de l'interface

Elles s'appliquent à **tout code nouveau ou repris**. Le code plus ancien ne les suit pas partout : on le met au niveau quand on y travaille, pas d'un seul coup.

## Organisation

| Dossier | Contient | Ne contient pas |
|---|---|---|
| `src/core` | les types échangés avec le serveur, les règles et les textes en fonctions pures | de React, de réseau |
| `src/api` | une méthode par route du serveur | de règle d'affichage |
| `src/ui` | les composants réutilisables : un geste ou un panneau par fichier | de règle métier qui se teste sans écran |
| `src/pages` | l'assemblage d'un écran et le choix de ce qui s'affiche selon les habilitations | le détail des formulaires |

Exemple de référence : la correction de saisie (`core/documentCorrection.ts`, `ui/DocumentCorrection.tsx`, `ui/DocumentEntryCancellation.tsx`, `ui/DocumentCorrectionHistory.tsx`).

## Règles d'écriture

- Une ligne tient en **140 caractères**.
- Pas de `any` : décrire la donnée, ou `unknown` puis vérifier.
- Jamais d'identifiant technique à l'écran : les noms viennent de `ui/names.tsx`.
- Un code reçu du serveur se traduit en une phrase qui dit quoi faire ; la table de ces phrases est dans `core`.
- Une phrase assemblée se découpe en morceaux d'affichage séparés, pour que chaque morceau se traduise.
- Les textes affichés sont en français ; l'anglais se complète avec `scripts/i18n-build.mjs`.
- Masquer un bouton n'est pas un contrôle : le serveur revérifie tout.

## Ce qui est vérifié automatiquement

`tests/conventions.test.mjs` (lancé par `npm test`) : aucun fichier de `src` ne peut **gagner** une ligne trop longue ou un `any`, et un fichier neuf n'en a aucun. Les écarts anciens sont recensés dans `tests/fixtures/conventions-ecarts.tsv` ; ce recensement ne doit que diminuer.

Pour le resserrer après un nettoyage :

```
SNAE_CONVENTIONS_UPDATE=1 node --test tests/conventions.test.mjs
```

Le rangement par rôle se vérifie à la relecture.
