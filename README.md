# Verlinde Onderhoudsplanner

Een werkend prototype voor Verlinde Beveiliging BV, uitgewerkt als opdracht voor Vicar. De planner helpt zaakvoerder Dirk om onderhoud op te volgen en bezoeken voor zijn team in te plannen.

Verlinde en alle gegevens zijn fictief.

## Het probleem en de oplossing

Dirk mist overzicht over het komende onderhoud en verliest veel tijd bij het inplannen. In BuildDesk staan de nodige gegevens verspreid over installatiefiches, werkbonnen en planning. Ontbrekende registraties en afwijkende invoer maken de opvolging moeilijk.

Deze oplossing brengt die informatie samen in één dagelijkse werkplek. De planner gebruikt de exportgegevens uit BuildDesk en maakt onderscheid tussen onderhoud dat nodig is, een ingepland bezoek en gegevens die controle vragen.

Tijdens de presentatie licht ik de analyse, gemaakte keuzes en concrete voorbeelden verder toe.

## Wat je kunt proberen

- Zien welk onderhoud te laat is of binnenkort vervalt.
- Klanten en installaties zoeken en hun fiches en historiek bekijken.
- Bezoeken inplannen, meerdere installaties bundelen en de bezetting van techniekers raadplegen.
- Overlappingen herkennen en bezoeken wijzigen of annuleren.
- Open werkbonnen, mogelijke dubbels en ontbrekende gegevens terugvinden.
- De planning raadplegen.

De onderhoudsberekeningen houden rekening met de historiek en de intervallen. Geschatte datums blijven herkenbaar. **Ingepland is niet uitgevoerd:** een afspraak vernieuwt de onderhoudstermijn niet automatisch.

## Toegang en scope

Het fictieve testaccount is vooraf ingevuld op het loginscherm. Klik op **Inloggen** om te starten. Deze login is gesimuleerd en biedt geen echte beveiliging.

Dit prototype richt zich op onderhoud en planning:

- De brongegevens zijn een momentopname van de BuildDesk-export van 9 december 2026.
- Nieuwe bezoeken worden lokaal in de browser bewaard. Ze synchroniseren niet tussen toestellen of tussen localhost en de online versie.
- Klant- en installatiegegevens en de geïmporteerde werkbonnen zijn alleen te lezen. Werkbonnen aanmaken of afsluiten en onderhoud als uitgevoerd registreren vallen buiten scope.
- Echte authenticatie, een gedeelde databank, offertes en facturatie zijn mogelijke vervolgstappen.

De import neemt alleen geselecteerde gegevens over. Toegangscodes en wachtwoorden uit de export zijn niet opgenomen; de ruwe CSV-bestanden worden buiten Git gehouden. Onzekere gegevens worden gesignaleerd en mogelijke dubbels worden niet automatisch samengevoegd.

## Mijn aanpak en bijdrage

Mijn focus lag op het begrijpen van Dirks dagelijkse werk en het vertalen daarvan naar een bruikbare onderhoudsplanner. Ik bepaalde de productrichting en de gewenste indeling, informatie, functies en huisstijl. Mijn bevindingen over BuildDesk en de exportgegevens besprak ik met Claude om mijn aannames te toetsen en mogelijke aandachtspunten te ontdekken.

Tijdens de ontwikkeling beoordeelde ik de opeenvolgende versies en gaf ik concrete feedback over gebruiksvriendelijkheid, navigatie, formuleringen en onderhoudsoverzichten.

## AI-ondersteuning

Ik gebruikte Claude voor de technische uitwerking. Claude schreef een groot deel van de code en de geautomatiseerde tests. Het beeld op het loginscherm is ook met AI gegenereerd.

Mijn bijdrage lag vooral bij de productkeuzes, visuele richting en het kritisch beoordelen en bijsturen van het resultaat.

## Lokaal starten

Gebouwd met Next.js, React, TypeScript, Tailwind CSS en Radix, met componenten in shadcn/ui-stijl. Vereist Node.js 20.9 of nieuwer en npm.

```bash
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000/). De opgeschoonde gegevens zijn meegeleverd in `data/data.json`; een database of nieuwe export is niet nodig.

```bash
npm test       # unit-tests
npm run lint   # codecontrole
npm run build  # productiebuild
npm start      # productieversie lokaal starten
```

Het importscript staat in `scripts/`, de onderhoudsregels in `src/lib/maintenance.ts` en de browsertests in `e2e/`.

## Controle en aandachtspunten

Tijdens de ontwikkeling beoordeelde ik verschillende versies op gebruiksvriendelijkheid, werking en vormgeving. Claude rapporteerde geslaagde geautomatiseerde controles op onderhoudsregels en belangrijke gebruikersflows.