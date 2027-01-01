# Fakultätsmanagement IuI

Interaktives Werkzeug für die Planung und Steuerung der Fakultät. Es führt die frühere Raumplanung und die frühere Personalplanung zusammen und löst beide ab; deren Versionsgeschichte ist in diesem Repository enthalten.
Es läuft **vollständig lokal im Browser**. Eingelesene Daten werden nicht gespeichert oder übertragen.

## Stand

| Etappe | Inhalt | Stand |
|---|---|---|
| 0 | Vergleichswerte beider Anwendungen festhalten | fertig |
| 1 | Rahmen mit Bereichen, gemeinsames Laden, Bereich Räume | fertig |
| 2 | Gemeinsamer Personenkern nach den Regeln der Personalplanung | fertig |
| 3 | Personalplanung umziehen, Startseite mit Kennzahlen | fertig |
| 4 | Gemeinsame Planung von Stellen und Räumen | fertig |
| 5 | Umstellung auf die neue Adresse, Hinweise auf den bisherigen Seiten | fertig |

Die beiden bisherigen Anwendungen bleiben erreichbar, verweisen aber auf diese und werden nicht mehr weiterentwickelt. Ihre Dateien lassen sich weiter verwenden, siehe „Gemeinsame Planung“.

## Benutzung

1. https://kamo23de.github.io/facultymanagement/ öffnen, oder `Fakultaetsmanagement.html` herunterladen und per Doppelklick im Browser öffnen. Auch online werden die Excel-Dateien nur im Browser verarbeitet und nicht hochgeladen.
2. Zwei Excel-Dateien auswählen oder in das Fenster ziehen: die **Raumplanung** und die **Personalliste**. Das geht zusammen oder nacheinander über „Datei ergänzen“. Ein neuer Stand einer Tabelle ersetzt dabei den alten. Dazu passt als dritte Datei der **Lehrbedarf** (Studiengänge, Studienordnungen, Aufnahme und Curriculum, ohne Personendaten).
3. Die **Startseite** zeigt die Bereiche Personal, Räume, Lehrkapazität und Freistellung & LVVO mit ihren wichtigsten Kennzahlen. Vor den Auswertungen die **Datenprüfung** ansehen.

Jeder Bereich erscheint nur, wenn die passende Tabelle geladen ist: Räume (mit Raum-Forecast und Raumbelegung) braucht die Raumplanungstabelle, Personal (mit Stellenplanung), Lehrkapazität und Freistellung & LVVO brauchen die Personalliste.

Zum Ausprobieren gibt es auf der Startseite eine Demo mit fiktiven Daten (`testdaten/Testdaten_Raumplanung.xlsx`, `Testdaten_Personalliste.xlsx` und `Testdaten_Lehrbedarf.xlsx`, mit absichtlich eingebauten Fehlern).

Auf dem iPad lässt sich die Anwendung in Safari über Teilen und „Zum Home-Bildschirm“ wie eine App ablegen.

## Funktionen

| Bereich | Reiter | Inhalt |
|---|---|---|
| Startseite | – | Personal: aktive Verträge je Mitarbeiterkreis am Stichtag, ohne ruhende Verträge und ohne Planmaßnahmen. Räume: genutzte Fläche und Zahl der Gebäude. Lehrkapazität: Lehrangebot am Stichtag in LVS je Semester nach LVVO, je Personalgruppe und ohne Planmaßnahmen (mit oder ohne genehmigte Freistellungen, je nach Schalter in Kapazität und Lehrverpflichtung), dazu die Zahl der Lehrenden. Freistellung & LVVO: Umfang der Freistellungen am Stichtag nach Grund, Zahl der LVVO-Zeitkonten und wie viele davon im Minus sind (Blätter „Ermäßigungen“ und „Lehre“). Darunter „Organisationsebenen“: Auswahl, welche Ebenen (Bereich, Labor, SAP-OE, Professur) die Anwendung zeigt |
| Datenprüfung | Raumdaten | Gefundene Blätter, Abgleich zwischen den Blättern und Analysebericht mit Fehlern, Warnungen und Hinweisen samt Excel-Zeile; Druck/PDF und CSV |
| Datenprüfung | Personaldaten | Prüfung der Personaldatei: Verträge, Studierende, Ermäßigungen und Lehre; CSV |
| Räume | Campus | Plan des Campus Westerberg, eingefärbt nach freien Arbeitsplätzen, Fläche oder Anzahl der Räume; in der Tabelle öffnet die Personenzahl hinter dem Gebäude das Fenster mit allen Personen des Gebäudes |
| Räume | Gebäude & Flächen | Flächen nach Nutzungsart je Gebäude, Räume je Etage, Raumliste; Klick auf einen Raum zeigt Details und Personen (ein Klick auf eine Person der Personalliste öffnet ihr Personenfenster, „Als Tabelle“ zeigt die Personen des Raums kompakt); „Personen im Gebäude“ (beim gewählten Gebäude) und die Personenzahl hinter jedem Gebäude in der Übersicht öffnen ein Fenster mit allen Personen, die laut Raumtabelle in einem Raum des Gebäudes sitzen, mit Raum, Mitarbeiterkreis, SAP-OE, Bereich und Vertragsende aus der Personalliste (Personen ohne Treffer dort mit Hinweis; ein Klick auf eine gefundene Person öffnet ihr Personenfenster) |
| Räume | Flächenbilanz | Flächen nach Nutzung (Eigennutzung, drittmittelfinanzierte Forschung, Vermietung), Rechtsverhältnis (Eigentum, Anmietung) und DIN 277, für die Fakultät oder die ganze Hochschule; Vergleich nach Gebäude, Liegenschaft oder Einheit; CSV und Druck |
| Räume | Organisation | Genutzte Fläche, Räume und Plätze je Cluster, Bereich, Labor, SAP-OE oder Professur; in einer Tabelle mit Summenzeile und kompakten Balken für die genutzte Fläche (ein Klick auf einen Balken zeigt die Grafik vergrößert im Fenster); Klick auf eine Einheit zeigt darunter ihre Räume und Personen mit Flächenanteil, Gesamtfläche des Raums sowie vorhandenen und genutzten Arbeitsplätzen |
| Räume | Freie Plätze | Freie Büroarbeitsplätze je Gebäude und Raum, filterbar; CSV |
| Räume | Raum-Forecast | Arbeitsplätze und Räume, die bis zu einem Semester oder Datum durch Vertragsende oder Ruhestand frei werden, mit Verlauf je Semester, betroffenen Räumen und Personen ohne Raum; rechnet geplante Stellen, Vertragsenden und Umzüge ein; filterbar nach Gebäude, Cluster (Bereiche und Professuren richten sich danach, Professuren auch nach dem Bereich; angeboten wird nur, was im gewählten Gebäude Räume mit Arbeitsplätzen nutzt), Bereich, Labor, Professur einschließlich „(ohne Professur)“ (wenn die Personalliste sie nennt; mit Cluster, Bereich oder Professur zählen die Kennzahlen zu freien Plätzen nur deren Räume, keine leeren Räume), Grund und Stelle; ein Klick auf die SAP-OE, den Bereich oder die Professur in den Listen zeigt alle Personen dieser Einheit mit aktivem Vertrag am Stichtag im Fenster wie in „Betreuung & WiMi“; CSV und Druck |
| Räume | Raumbelegung | Personen und geplante Stellen per Ziehen oder Klick Räumen mit Arbeitsplätzen zuordnen, neue Personen anlegen, Belegung zu einem späteren Datum ansehen, Änderungen einzeln zurücknehmen; mit Personalliste nach Cluster, Bereich, Labor und Professur (einschließlich „(ohne Professur)“, wenn die Personalliste sie nennt) filterbar (passende Personen und neu angelegte Personen, Räume, die passende Personen heute oder geplant nutzen; leere Räume nur ohne Filter; angeboten werden nur Cluster, Bereiche und Professuren mit mindestens einem passenden Raum, z. B. mit freien Plätzen); in den Listen der Änderungen und geplanten Stellen zeigt ein Klick auf die SAP-OE alle Personen der SAP-OE mit aktivem Vertrag am Stichtag im Fenster wie in „Betreuung & WiMi“; Ausgabe als Excel und PDF (Druckdialog) |
| Personal | Mitarbeiterkreise | Aktive Stellen der Fakultät und je Cluster |
| Personal | Semesterverlauf | Bestand, Zu- und Abgänge je Semester |
| Personal | Betreuung & WiMi | Studierende je Professur und je WiMi, WiMi je Professur; WiMi-Ausstattung wahlweise je Cluster, Bereich, Labor oder SAP-OE |
| Personal | Detailansicht | Personen nach Cluster, Bereich, Labor und SAP-OE (Professur in der erweiterten Ansicht), mit Personenfenster; es nennt auch den Raum laut Raumtabelle und einen geplanten Umzug |
| Personal | Stellenplanung | Prognose, Stellenplan mit Nachbesetzung, neuer Stelle und geändertem Vertragsende, Zielwerte (in Arbeit, einblendbar über „WIP-Bereiche“); gemeinsame Planung als JSON speichern und laden, auch Dateien der bisherigen Personalplanung |
| Lehrkapazität | Kapazität | In Arbeit: Lehrangebot je Cluster und SAP-OE, erforderliche Kapazität je Studiengang (mit der Tabelle „Lehrbedarf“ je Studienordnung und im Verlauf der Studienjahre, dazu der Bedarf aus dem Curriculum mit gemeinsamen Veranstaltungen), Bilanz und Auslastung |
| Freistellung & LVVO | Freistellungen | In Arbeit: Freistellungen je Person mit Rolle, Zeitraum und Stand, Verlauf je Semester, Umfang nach Grund, Quote nach § 9 |
| Freistellung & LVVO | Lehrverpflichtung | In Arbeit: Regellehrverpflichtung, Ermäßigungen und Soll nach LVVO je Cluster und Person, Regelwerk |
| Freistellung & LVVO | LVVO-Zeitkonten | In Arbeit: Kontostand aller Lehrenden je Semester, gehaltene Lehre, CSV, Dokumentation nach § 18 |

Alle Tabellen und die Personenliste der Planung lassen sich per Klick auf die Überschrift sortieren: aufsteigend, absteigend, ursprüngliche Reihenfolge. CSV-Dateien übernehmen die Sortierung. In den Bereichen Personal, Lehrkapazität und Freistellung & LVVO wechselt der Klick zwischen auf- und absteigend.

Die Funktionen und Rechenregeln der Bereiche Personal, Lehrkapazität und Freistellung & LVVO beschreibt [docs/Personal.md](docs/Personal.md).

## Erwarteter Aufbau der Excel-Datei

Blätter und Spalten werden an den Überschriften erkannt, nicht am Blattnamen.

| Blatt | Nötige Spalten | Weitere Spalten |
|---|---|---|
| IuI_Vorlesungsraeume | room_name, room_type_name | building_name, room_number_of_seats, room_base_area |
| IuI_Personal | Raum („AA 0006, Büroraum“), Nachname | Gebäude, Bezeichnung, Vorname, Org-Einheit |
| IuI_freiePlätze | Raum-Nr., Soll Arbeitsplätze Büro | Raumbezeichnung, Belegte und Freie Anzahl Arbeitsplätze |
| IuI_Flaechen (optional) | Raum, Org.-Zuordnung, Anteil Raumfläche [m²] | Geb., Lieg., Raumbezeichnung, Nutzungsart, DIN 277-1 ID, DIN 277 - Flächengliederung, Rechtsverhältnis, Forschungsfläche drittmittelfinanziert, Summe Raumfläche [m²], Professur |
| Ältere Flächenliste (optional) | Raum-Nr., Anteilige Nutzungsfläche [m²] | Raumbez., DIN 277-1, Professur |
| Personal (eigene Datei: Personalliste) | Name, dazu mindestens sechs bekannte Spalten, darunter eine Vertragsangabe | Personalnummer, Vorname, Mitarbeiterkreis, ArbAnteil, VZÄ, Vertragsart, Beginn, Vertragsende, Ruhestand, ruht bis, Ruheanteil, Vertretung für, kw, Cluster, SAP-OE, Laborbereich, Labor (auch „Labore“), Laborbereich_alt, Professur, TrfGr, Deputat, LVVO-Gruppe |
| Cluster (in der Personalliste, optional) | „Cluster“ im Blattnamen und beide Spalten | Abkürzung, Name |
| Laborbereiche (in der Personalliste, optional) | Blattname „Laborbereiche“ oder „Laborbereich“ und zwei der Spalten, sonst alle vier | Abkürzung, Name, Sprecher (Personalnummer), Stellvertretung (Name oder Personalnummer, darf leer sein), Typ (Laborbereich, Werkstatt oder Dekanat; optional) |
| Labore (in der Personalliste, optional) | Blattname „Labore“ oder „Labor“ und zwei der Spalten, sonst alle vier | Abkürzung, Name, Leitung/Sprecher*In (Personalnummer), Laborbereich (Abkürzung), Typ (Labor oder Team; optional) |

Im Blatt Personal stehen Cluster, Laborbereich und Labor als Abkürzung; ohne Abkürzung geht auch der volle Name. Das Blatt Studierende und gespeicherte Planungen dürfen den Cluster ebenso als Abkürzung oder mit vollem Namen nennen. Die Anwendung zeigt den vollen Namen, bei Clustern in den Zeilen der Personenlisten nur die Abkürzung (Überschriften, Summenzeilen und das Fenster einer Person nennen den Namen), bei einer unbekannten Abkürzung diese mit dem Zusatz „(unbekannt)“. Einträge mit Lücken (z. B. ohne Abkürzung) meldet die Datenprüfung als Fehler, sie zählen aber mit.

Die Spalte „Typ“ bestimmt die Bezeichnungen in allen Ansichten (`src/js/kern/typ.js`): Eine einzelne Einheit heißt nach ihrem Typ, zum Beispiel „Team Studienbüro“ oder „Werkstatt Mechanik“. Die Ebene über den Laboren heißt in Spalten, Auswahlfeldern und Gliederungen immer „Bereich“, die Ebene darunter „Labor“ oder „Team“, bei beiden Typen „Labor/Team“. Eine Einheit ohne Angabe gilt als „Laborbereich“ bzw. „Labor“. Zuordnungen und Summen ändern sich durch den Typ nicht.

Ausgeblendete Spalten werden in allen Blättern ignoriert; die Datenprüfung nennt sie. Spalten mit dem Zusatz „_alt“ dienen nur der Prüfung und werden dafür auch ausgeblendet gelesen: Mit „Laborbereich_alt“ wird geprüft, ob die Laborbereiche richtig übertragen wurden.
| Studiengänge, Studienordnungen, Aufnahme, dazu für das Curriculum Module, Lehrformen, Gruppengrößen, Curriculum, Verbleib, Lehraufträge & Export (Tabelle „Lehrbedarf“, optional) | siehe [docs/Personal.md](docs/Personal.md) | |
| Studierende, Rollen, Ermäßigungen, Lehre, Zeitkonto (in derselben Datei, optional) | siehe [docs/Personal.md](docs/Personal.md) | |

Das Blatt IuI_Flaechen liefert die Flächen der Büros und Nebenräume. Spalten zu Laborbereich und Labor bleiben unbeachtet; die Spalte „Professur“ dient nur dem Abgleich mit der Personalliste. Es kann auch als eigene Datei mitgeladen werden. Ohne dieses Blatt sind nur die Flächen der Vorlesungsräume bekannt.

## Rechenregeln

- Räume werden über die Raumnummer zusammengeführt: „AA 0006“, „AA0006“ und „AA 0006, Büroraum“ sind derselbe Raum.
- Etage: die ersten beiden Ziffern der Nummer, mit Minus das Untergeschoss („-120“ = 1. UG; Annahme: „-008“ = ebenfalls 1. UG).
- Freie Plätze = Soll − belegt, mindestens 0. Überbelegte Räume werden getrennt gezählt und nicht verrechnet.
- „Belegt“ stammt aus dem Blatt IuI_freiePlätze. Abweichungen vom Personalblatt meldet die Datenprüfung.
- Die Nutzungsart wird aus der Raumbezeichnung abgeleitet, ersatzweise aus der DIN-277-Angabe (Regeln in `src/js/raeume/raum.js`).
- Bei abweichenden Flächen hat die Flächenliste Vorrang, außer bei Lehrräumen, die laut IuI_Flaechen nicht der Fakultät gehören.

## Abgleich zwischen den Blättern

Angaben, die auf mehreren Blättern stehen, vergleicht die Datenprüfung je Raum. Jede Abweichung steht mit beiden Werten und Excel-Zeilen im Analysebericht.

- Raumbezeichnung und DIN-Gruppe müssen wörtlich übereinstimmen.
- Flächen müssen auf 0,01 m² übereinstimmen. Bis 1 m² Unterschied ist es ein Hinweis, darüber eine Warnung.
- Der Raumtyp der Vorlesungsräume wird mit der DIN-Gruppe verglichen: Hörsäle, Seminarräume und PC-Pools gehören zu NUF 5, Besprechungsräume zu NUF 2, Labore und Werkstätten zu NUF 3 oder NUF 5. „Sonderräume“ sind nicht vergleichbar.
- Org.-Zuordnung: verglichen wird, ob der Raum auf beiden Blättern zur Fakultät gehört.
- Belegte Arbeitsplätze werden mit der Zahl der Personen im Personalblatt verglichen.

## Personalliste und Forecast

- Personen der Raumtabelle und der Personalliste werden über den Namen verbunden, weil die Raumtabelle keine Personalnummer enthält. Umlaute, Akzente und Titel zählen nicht. Ein zusätzlicher Vorname oder ein Doppelname gilt als Treffer, wenn er eindeutig ist, und wird gemeldet.
- Für Verträge gelten in allen Bereichen dieselben Regeln (`src/js/kern/vertrag.js`): Spalten und Schreibweisen, Daten ab 2100 als offen, kw nur bei „x“ oder „ja“, Vertragsende unbefristeter Verträge als Ruhestand, Ruheanteil. Vollständig doppelte Zeilen zählen einmal, Verträge mit Beginn nach dem Ende bestimmen die Nutzung nicht.
- Die Nutzung endet mit dem früheren Datum aus Vertragsende und Ruhestand. Bei mehreren Verträgen zählt das späteste Ende. Der Platz ist ab dem Folgetag frei.
- „Stelle entfällt“: kw-Vermerk oder Vertretung. Alle anderen gelten als voraussichtlich nachbesetzt.
- Ruhende Beschäftigungen belegen ihren Platz weiter; die Datenprüfung nennt sie.
- Personen, die nicht in der Personalliste stehen oder kein Ende haben, fehlen im Forecast und werden dort als Anzahl ausgewiesen.
- Die Fläche eines Raums verteilt sich gleichmäßig auf seine Arbeitsplätze, bei Überbelegung auf die Personen. So ergibt sich die genutzte Fläche je Einheit.
- Genutzte Fläche auf der Startseite: Eigennutzung und drittmittelfinanzierte Forschung der Fakultät laut IuI_Flaechen, ohne vermietete Flächen. Fehlt das Blatt, zählen die Räume der übrigen Blätter.
- Semester: Sommer ab 1. März, Winter ab 1. September.
- Geplante Maßnahmen rechnet der Forecast ein, siehe „Gemeinsame Planung“.

## Flächenbilanz

- Grundlage ist allein das Blatt IuI_Flaechen. Es enthält die ganze Hochschule; voreingestellt ist die Org.-Zuordnung der Fakultät. In die übrigen Reiter kommen nur Räume der Fakultät und Räume, die in einem anderen Blatt stehen.
- Geteilte Räume zählen mit dem Anteil je Nutzer.
- Drittmittelfinanzierte Forschung ist in den Daten ein Merkmal der Eigennutzung. Die Bilanz führt sie getrennt, damit die Summe aufgeht.
- „SF“ (Sanitärflächen) ist keine Gruppe der DIN 277, sondern gehört nach der Norm zu NUF 7.
- Die Datenprüfung gleicht das Blatt in sich (Anteile und Summe, DIN-ID und Gruppe, Gebäude) und mit den übrigen Blättern ab.

## Organisationsstruktur

- Die Einheiten eines Raums (Cluster, Bereich, Labor, SAP-OE, Professur) folgen allein aus den Personen, die dort sitzen, und ihrem Eintrag in der Personalliste. Angaben zu Einheiten in der Raumplanungstabelle werden nicht verwendet.
- Ebenen: Cluster › Bereich › Labor › SAP-OE (meist eine Professur, wie im SAP hinterlegt). Das Labor erscheint, wenn die Personalliste es nennt; im Code heißt es `elab`, denn `labor` steht dort für den Bereich (`src/js/kern/labor.js`). Dazu optional die Professur als eigene Ebene. Sie ist eine Spalte der Personalliste, typisch für Professorinnen, Professoren und ihre wissenschaftlichen Mitarbeitenden.
- Die Spalte „SAP-OE“ hieß früher „Organisationseinheit“; beide Überschriften werden erkannt.
- Auswahl der Ebenen auf der Startseite (`src/js/kern/ebenen.js`): Abgewählte Ebenen fehlen in allen Auswahlfeldern, Gliederungen, Tabellen, Fenstern und CSV-Ausgaben und werden nicht geprüft. Der Cluster bleibt immer an. Eingelesene Daten, Planungsdateien und die Excel-Ausgabe der Raumplanung ändern sich nicht. Tabellen unter dem Cluster (WiMi-Ausstattung, Kapazität, Lehrverpflichtung) folgen von sich aus der feinsten eingeschalteten Ebene: SAP-OE, sonst Labor, sonst Bereich. Der Browser merkt sich nur die abgewählten Ebenen, keine Daten.
- Die Professur zählt nur, wenn sie ausdrücklich gefüllt ist: Fehlt die Spalte oder ist sie leer, entfallen Ebene, Spalten und Abgleich in allen Ansichten.
- Die Spalte „Professur“ der Flächenliste wird mit den Personen im Raum abgeglichen: Steht dort eine Professur, die keiner Person im Raum laut Personalliste zugeordnet ist, meldet die Datenprüfung eine Warnung, bei bloß anderer Schreibweise einen Hinweis. Räume ohne Person der Personalliste, etwa Labore, werden nicht verglichen. Das Raumfenster zeigt beide Angaben.
- Nutzen Personen mehrerer Einheiten einen Raum, gehört er zu allen. Die Fläche verteilt sich auf die Arbeitsplätze.
- Räume ohne Person der Personalliste bleiben ohne Einheit, zum Beispiel Labore, Seminarräume und leere Büros. Der Reiter „Organisation“ zeigt sie in eigenen Zeilen.
- Die „Org.-Zuordnung“ der Flächenliste bestimmt weiter, welche Räume zur Fakultät gehören.
- Die Ebenen stehen in `src/js/kern/personal.js` (`PEBENEN`).

## Raumbelegung planen

- Geplante Belegung = Belegung laut Tabelle + Zugänge − Abgänge. Arbeitsplätze werden je Raum gezählt, einzelne Platznummern gibt es nicht.
- Überbelegung ist möglich und wird gekennzeichnet.
- Die Excel-Ausgabe behält Aufbau und Spalten der eingelesenen Blätter und enthält die geplante Belegung, dazu die Blätter „Planung“ (Änderungen) und „Betroffene Räume“. Wieder eingelesen gilt die Planung als neuer Stand. Neue Personen ohne Raum stehen nur im Blatt „Planung“.
- Die Excel-Ausgabe enthält aus der Personalliste nur die SAP-OE umziehender Personen (Blatt „Planung“) und die Namen, auf die sich geplante Nachbesetzungen beziehen (Blatt „Geplante Stellen“).
- Die übrigen Reiter des Bereichs Räume und die Datenprüfung zeigen weiter die eingelesenen Daten.

## Gemeinsame Planung

Stellenplanung und Raumbelegung bilden eine Planung. Der Schalter **PLAN** in der Kopfzeile rechnet sie ein oder zeigt nur die eingelesenen Daten.

- **Geändertes Vertragsende:** Der Arbeitsplatz wird ab dem Folgetag des geplanten Endes frei, bei Entfristung gar nicht.
- **Nachbesetzung:** Sie belegt ab ihrem Beginn den Raum der bisherigen Person. Hat diese mehrere Räume, gilt der erste mit Arbeitsplätzen; ist sie in der Planung umgezogen, der neue Raum. In der Raumbelegung lässt sich ein anderer Raum wählen.
- **Neue Stelle:** Sie hat zunächst keinen Raum und steht im Forecast unter „Personen ohne Raum“, bis ihr in der Raumbelegung einer zugewiesen ist.
- **Umzüge und neue Personen** haben kein Datum. Der Forecast behandelt sie als vollzogen.
- Die Raumbelegung zeigt die Belegung an einem wählbaren Tag. Heute gilt die Raumtabelle, auch wenn ein Vertrag schon abgelaufen ist.
- Geplante Stellen belegen unabhängig vom Umfang einen ganzen Arbeitsplatz.
- **Planungsdatei:** „Planung speichern“ legt Stellen, Räume und Umzüge in einer JSON-Datei ab. Beim Laden werden Umzüge über Name und bisherigen Raum zugeordnet, Stellen wie in [docs/Personal.md](docs/Personal.md) beschrieben. Was nicht zur geladenen Tabelle passt, wird einzeln gemeldet.
- **Ältere Dateien:** JSON-Dateien der Personalplanung lassen sich laden. Die Excel-Ausgabe der Raumplanung wird wie bisher als neuer Stand der Raumtabelle eingelesen.

## Feedback

Der Knopf **Feedback** in der Kopfzeile nimmt Fehler, Verbesserungen und allgemeine Rückmeldungen entgegen. Ein GitHub-Konto ist nicht nötig: Ein Weiterleitungsdienst legt daraus ein Issue in einem privaten Repository an.

- Gesendet werden nur der Dialoginhalt und, abwählbar, Ansicht, Art der Daten (Demo oder eigene Tabellen), Bildschirmgröße und Browser. Enthält der Text Namen oder Personalnummern aus den geladenen Tabellen, warnt der Dialog vor dem Senden.
- Es ist derselbe Dienst wie für die bisherigen Anwendungen; Code und [Anleitung](feedback-worker/ANLEITUNG.md) liegen im Ordner `feedback-worker/`. Rückmeldungen beider Anwendungen landen im selben Repository; die der Raumplanung beginnen im Betreff mit „Raumplanung:“.
- Die Adresse steht in `feedback.config.json`. Ist sie leer, ist Senden gesperrt und die Anwendung hat keinerlei Netzwerkzugriff.

## Datenschutz

- Eine Content-Security-Policy verbietet dem Browser jede Netzwerkverbindung; SheetJS und Chart.js sind eingebettet. Einzige Ausnahme ist die Adresse des Feedback-Dienstes, die nur der Feedback-Dialog nutzt. App-Symbole und Manifest lädt der Browser vom eigenen Speicherort.
- Für die Bereiche Personal, Lehrkapazität und Freistellung & LVVO liest die Anwendung die ganze Personaldatei in den Arbeitsspeicher, auch Tarifgruppen, Deputate und Gründe für Ermäßigungen. „Neu beginnen“ oder das Schließen des Fensters entfernt alles. Im Browser gespeichert wird nur, ob die WIP-Bereiche eingeblendet sind.
- **Echte Excel-Dateien gehören nicht in dieses Repository**, es ist öffentlich. Die `.gitignore` schließt sie aus.

## Entwicklung

```
npm install
npm run build      # schreibt Fakultaetsmanagement.html aus src/
npm test
npm run testdaten  # erzeugt die fiktiven Testdaten neu
```

| Ordner | Inhalt |
|---|---|
| `src/js/kern/` | Einlesen, Personen, Einheiten, Tabellen, Bereiche, Feedback; hängt von keinem Fachbereich ab |
| `src/js/raeume/` | Raummodell, Flächenbilanz, Prüfungen, Forecast, Raumbelegung und ihre Ansichten |
| `src/js/personal/` | Bereiche Personal, Lehrkapazität und Freistellung & LVVO: Einlesen, Rechenkern, LVVO, Prüfungen, Ansichten, Stellenplanung (`plan/`). Der Quelltext stammt aus der Personalplanung |
| `feedback-worker/` | Weiterleitungsdienst für Rückmeldungen (Cloudflare Worker) |
| `icons/`, `manifest.webmanifest` | Symbole und Angaben für den Home-Bildschirm |
| `docs/` | Beschreibung der Bereiche Personal, Lehrkapazität und Freistellung & LVVO |
| `tests/referenz/` | Vergleichswerte beider Ausgangsanwendungen für die Demodaten, Stichtag 17.12.2026 |

Ein neuer Bereich oder Reiter braucht einen Eintrag in `src/js/kern/bereiche.js`.

`tests/referenz.test.js` vergleicht jede Änderung mit den Ausgangsanwendungen: Modell, alle Ansichten und CSV-Ausgaben der Raumplanung, dazu Bestand, Lehre und Befunde der Personalplanung je Semester. Weicht ein Wert ab, ist das ein Fehler oder eine gewollte Regeländerung. Nur im zweiten Fall die Werte mit `node tests/referenz/erfassen.js raeume` neu erfassen.

Die Historien beider Repositories sind enthalten. Ältere Änderungen zeigt `git log --follow <Datei>`.

## Lizenz

Das Projekt steht unter der [GNU General Public License, Version 3](LICENSE). Eingebettet sind SheetJS (Apache 2.0) und Chart.js (MIT).
