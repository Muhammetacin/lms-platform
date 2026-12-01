# ADR-121 — Zichtbaarheid van cursusbewijzen

Bijgewerkt in [#94](https://github.com/Muhammetacin/lms-platform/issues/94). Deelnemers zien hun behaalde bewijzen op hun eigen profiel, ook nadat hun cursustoegang is ingetrokken. Alle behaalde bewijzen tellen automatisch mee op het scorebord van de organisatie, inclusief eerder behaalde bewijzen. De oude deelinstelling heeft geen invloed meer.

Actieve deelnemers kunnen binnen hun eigen organisatie de prestaties van collega’s bekijken. Het scorebord toont alleen deelnemers met minstens één bewijs, met aparte aantallen voor badges en certificaten. Persoonlijke gegevens en de profielfoto zijn alleen zichtbaar op het eigen profiel.

De browseracceptatietest controleert automatische zichtbaarheid en organisatiegrenzen. Acceptatie op de testomgeving wordt bij de pull request geregistreerd.
