# Bonus 5.3 — Liste de courses

## Spécification

La liste de courses est locale au navigateur et conservée dans IndexedDB. Chaque article comporte un nom, une quantité éventuellement à préciser, une unité éventuellement à préciser et un état coché/décoché. Les articles manuels exigent un nom non vide, une quantité finie strictement positive et une unité. Un ingrédient de recette sans quantité catalogue est proposé avec une quantité et une unité à préciser, jamais estimées.

La fusion est autorisée seulement si le nom est identique après suppression des espaces superflus, normalisation Unicode et comparaison insensible à la casse/aux accents, si l’unité est identique et si les quantités sont compatibles (deux valeurs positives connues, ou toutes deux à préciser). Aucune conversion d’unité n’est effectuée. Les états cochés et décochés ne sont pas fusionnés.

## Scénarios Gherkin

```gherkin
Fonctionnalité: Gérer une liste de courses locale

  Scénario: Ajouter un article manuel
    Étant donné une liste vide
    Quand j’ajoute « Pommes », quantité 3, unité « pièce »
    Alors la liste contient un article « Pommes » avec quantité 3 et unité « pièce »
    Et cet article est décoché

  Scénario: Modifier, cocher et supprimer un article
    Étant donné un article « Lait », quantité 1, unité « L »
    Quand je modifie sa quantité à 2
    Et je le coche puis le décoche
    Alors sa quantité vaut 2 et il est décoché
    Quand je le supprime
    Alors la liste est vide

  Scénario: Fusionner les quantités compatibles
    Étant donné un article « Café », quantité 250, unité « g »
    Quand j’ajoute «  café  », quantité 50, unité « g »
    Alors un seul article subsiste avec quantité 300

  Scénario: Conserver les unités incompatibles séparément
    Étant donné un article « Farine », quantité 1, unité « kg »
    Quand j’ajoute « farine », quantité 500, unité « g »
    Alors deux articles subsistent sans conversion

  Scénario: Ne pas fusionner une quantité inconnue avec une quantité connue
    Étant donné un article « Œuf » dont la quantité est à préciser
    Quand j’ajoute « oeuf », quantité 2, unité « pièce »
    Alors deux articles subsistent et la quantité inconnue le reste

  Scénario: Refuser une quantité manuelle invalide
    Quand j’ajoute un article avec quantité 0, négative, infinie ou non numérique
    Alors l’opération échoue sans modifier la liste

  Scénario: Ajouter un ingrédient de recette sans quantité catalogue
    Étant donné un ingrédient manquant reconnu par la correspondance recette-produit existante
    Et que le catalogue ne fournit aucune quantité
    Quand je confirme l’ajout à la liste
    Alors l’article est affiché « quantité à préciser »
    Et aucune quantité n’est inventée

  Scénario: Conserver la liste après rechargement
    Étant donné un article enregistré dans IndexedDB
    Quand je recharge l’application
    Alors le nom, la quantité, l’unité et l’état coché sont inchangés

  Scénario: Préserver les données existantes lors de la migration
    Étant donné une base de version antérieure avec des produits et un cache
    Quand la nouvelle version Dexie s’ouvre
    Alors tous les produits et toutes les entrées de cache sont conservés sans altération

  Scénario: Distinguer une liste vide et une erreur de stockage
    Quand le chargement réussit sans article
    Alors l’interface affiche l’état vide
    Quand la lecture IndexedDB échoue
    Alors l’interface affiche une erreur et propose une nouvelle tentative
```

## Critères mesurables

- Chaque commande d’ajout, modification, cochage/décochage ou suppression met à jour l’interface après confirmation du stockage.
- Après rechargement, 100 % des champs persistés et de l’état coché d’un article de test sont identiques.
- Les articles manuels avec nom vide, quantité non finie ou quantité ≤ 0 sont refusés sans écriture.
- Une fusion n’a lieu que si le nom normalisé, l’unité exacte, la compatibilité des quantités et l’état coché sont identiques ; les sommes restent finies et positives.
- Les quantités ou unités inconnues d’une recette sont affichées comme « quantité à préciser » sans conversion ni valeur inventée.
- La migration conserve exactement les enregistrements des magasins existants et ajoute un magasin dédié à la liste.
- Les états chargement, erreur récupérable et liste vide sont distincts et accessibles ; aucun ajout au stock n’est lié au cochage.
- L’interface ne déborde pas horizontalement à 360 × 640 px et 1440 × 900 px. Ces deux tailles devront être contrôlées dans un navigateur.
