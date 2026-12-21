# Cognexus

Cognexus est une application web de graphe de connaissances destinée à structurer un projet de recherche.

Elle permet de relier visuellement des concepts, articles, hypothèses, expériences, résultats et sections de manuscrit dans un même espace interactif.

## Fonctionnalités

- création et édition de nœuds de connaissances ;
- relations typées entre les nœuds ;
- recherche plein texte et filtres par type ;
- fiches détaillées avec résumé, statut, tags, référence, lien et notes ;
- visualisation interactive du graphe ;
- sauvegarde automatique dans le navigateur ;
- import et export de projets au format JSON ;
- mode clair et sombre ;
- installation en PWA ;
- fonctionnement compatible avec GitHub Pages.

## Stockage

La version actuelle stocke les données localement dans le navigateur. L’export JSON permet de sauvegarder ou transférer un projet vers un autre appareil.

## Déploiement

Le site est entièrement statique et peut être publié directement avec GitHub Pages depuis la branche `main`.


## Générer un graphe Zotero

Ouvrir Cognexus, choisir **Zotero**, coller une [clé personnelle de lecture](https://www.zotero.org/settings/keys/new) et cliquer sur **Générer le graphe**. La lecture de la bibliothèque personnelle suffit. Les droits d’écriture et d’accès aux fichiers ne sont pas nécessaires.

Cognexus demande à Zotero l’identifiant du compte, puis lit les collections et références par pages de 100. Les relations représentent le classement et les liens « Connexe » saisis dans Zotero. Les collections de groupe, notes, PDF et citations extraites des textes sont exclus. Les résumés sont limités à 480 caractères.

Un nouvel import ajoute les références et relations manquantes. Les modifications locales sont conservées. Les suppressions et corrections effectuées dans Zotero ne sont pas répercutées automatiquement. Les métadonnées sont sauvegardées dans le navigateur et incluses dans les exports JSON. La clé reste en mémoire pendant la requête et est exclue du cache et des exports.
