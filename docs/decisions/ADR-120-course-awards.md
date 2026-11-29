# ADR-120 — Uitgifte van cursusbewijzen

Een beheerder kiest in een conceptcursus voor een badge, een certificaat of geen bewijs. Publicatie vergrendelt deze instelling, de lesstructuur en de slaaggrenzen. Bestaande cursussen behouden standaard geen bewijs. Uitgifte gebeurt bij afronding van alle lessen, inclusief de vereiste quizpogingen en goedgekeurde taken.

Lesafronding, quizpogingen en taakgoedkeuring nemen bij cursussen met een bewijs dezelfde rijvergrendeling op het lidmaatschap. De voortgangsactie en eventuele uitgifte zitten in één database-transactie. Een unieke beperking waarborgt één bewijs per cursus en lidmaatschap. Een beheerder kan een geldig ingediende taak ook beoordelen nadat de cursustoegang is ingetrokken.

Het bewijs bewaart de naam van de deelnemer, de cursus en de organisatie op het moment van uitgifte. Intrekken van cursustoegang en naamswijzigingen wijzigen de bewijsregistratie niet. Een toekomstige wijziging van de vereisten kan via een nieuwe cursus plaatsvinden. Een bewijs is gekoppeld aan het bestaande account en de organisatie.
