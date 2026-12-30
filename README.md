# EduNote Pro

Gestion scolaire pour le primaire, le collège et le lycée : notes et bulletins, absences, scolarité et reçus, espace parents.
Application web installable (PWA) : React, TypeScript, Vite, Firebase.

## Profils

| Profil | Accès | Peut faire | Consulte seulement |
| --- | --- | --- | --- |
| Chef d'établissement | Compte, puis « Créer mon établissement » | Profil et logo, classes, matières, élèves, codes, règles de calcul, clôture, publication des résultats | Notes, absences, paiements, dépenses, soldes |
| Enseignant | Compte + code `ENS-` | Notes et appel de ses classes | Bulletins de ses classes |
| Éducateur | Compte + code `EDU-` | Appel, permutations, contacts parents, publication des résultats | Toutes les classes |
| Économe | Compte + code `ECO-` | Lignes de recettes, encaissements, reçus, dépenses, caisse et banque, annulations | Élèves |
| Parent | Code `PAR-` seul | Messages à l'école | Résultats publiés, absences, scolarité, reçus de ses enfants |

Un chef d'établissement qui enseigne aussi utilise le code enseignant de son école : il obtient un second espace.

## Démarrage d'une école

1. Créer l'établissement, puis ajouter le logo (**Établissement**).
2. Créer les classes. Les matières et coefficients proposés sont à vérifier et à adapter (**Classes & Matières**).
3. Inscrire ou importer les élèves (Excel/CSV), puis imprimer les codes parents (**Élèves**).
4. Remettre les codes au personnel, puis affecter les enseignants (**Personnel & Codes**).
5. Régler les périodes, coefficients, arrondis et appréciations (**Calcul des notes**).

## Dépenses

L'économe les enregistre dans **Recettes & Dépenses > Dépenses** : catégorie (ou nouvelle catégorie), motif, bénéficiaire, montant, mode de paiement et numéro de la pièce justificative. Chaque dépense a un bon imprimable à signer. Comme un encaissement, elle ne se modifie pas : elle s'annule avec un motif.

## Caisse et banque

Dans **Recettes & Dépenses > Caisse et banque**, l'économe suit trois comptes : caisse, Mobile Money et banque.

1. Indiquer le **montant de départ** de chaque compte : l'argent présent au début de la journée choisie. Les opérations plus anciennes ne sont pas ajoutées.
2. Les paiements et les dépenses s'ajoutent seuls, selon leur mode (virement et carte : banque).
3. Enregistrer les dons et subventions avec **Autre recette**, les dépôts et retraits avec **Transfert**.

Le livre de chaque compte s'imprime et s'exporte en Excel. Une erreur s'annule avec un motif.

## Passage à l'année suivante

1. Vérifier que toutes les notes sont saisies, puis ouvrir **Années scolaires** (chef d'établissement).
2. Choisir la classe des élèves admis et contrôler la décision proposée pour chacun : admis, redouble, quitte l'établissement. Pour les classes d'examen, corriger selon les résultats.
3. Valider. Les classes sont recopiées avec leurs matières et coefficients ; l'opération se fait d'un bloc et ne s'annule pas automatiquement.
4. L'économe clique sur **Reconduire les lignes de l'an dernier** (**Recettes & Dépenses**), puis vérifie montants et dates.

Les bulletins des années closes restent consultables. Les impayés deviennent des arriérés, y compris pour les élèves partis.

## Mise en service

Dans la console Firebase, **Authentication > Sign-in method**, activer **E-mail/Mot de passe**, **Google** et **Anonyme** (connexion des parents par code).

```bash
npm install
npx firebase login
npm run deploy:rules   # règles de sécurité : à publier en même temps que l'application
npm run build          # fichiers à héberger dans dist/
```

L'application et `firestore.rules` vont ensemble : l'une sans l'autre provoque des accès refusés.

## Développement

```bash
npm run emulators      # base locale (Java 21 requis)
npm run dev:emulators  # application reliée à la base locale
npm test               # calculs, finances, import, permutations
npm run test:rules     # droits d'accès (émulateurs démarrés)
npm run lint           # typage
```

`npm run dev` utilise la vraie base de données.

## Limites connues

- SMS, WhatsApp, appel et e-mail s'ouvrent sur l'appareil de l'utilisateur ; rien n'est envoyé automatiquement.
- Les notifications s'affichent lorsque l'espace parent est ouvert.
- Pas de paiement en ligne : l'économe enregistre les versements reçus.
- Pas encore d'emploi du temps.
- Les soldes viennent des saisies : ils sont à comparer régulièrement à l'argent compté et au relevé bancaire.
- Les pièces justificatives se conservent sur papier : l'application n'enregistre que leur numéro.
