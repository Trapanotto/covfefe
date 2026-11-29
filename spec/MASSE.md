# Maßblatt Brühwerk 2 — Bauteilmaße (verbindlich für alle Baugruppen-Dateien)

Technisches Maßblatt für den generischen Kaffeevollautomaten laut `spec/KONZEPT.md`. Alle Angaben in **mm**, Gewicht und Volumen in den angegebenen Einheiten. Die Maße sind realistische Richtwerte typischer Bauweise. Hauptmaße = Bounding-Box bzw. Nennmaß, nicht Toleranz. Koordinaten beziehen sich auf den Ursprung in der Bodenmitte (+X rechts, +Y oben, +Z vorne) gemäß KONZEPT.

**Konventionen**

- Schlauchangaben „Ø a×b“: a = Außen-Ø, b = Innen-Ø (Silikon Ø 6×3 = außen 6 mm, innen 3 mm; PTFE Ø 4×2 = außen 4 mm, innen 2 mm).
- Gewinde nach ISO 228 (G) bzw. ISO 261 (M).
- Teilenummern entsprechen der Registry (100 Gehäuse, 200 Wasser, 300 Thermik, 400 Brühgruppe, 500 Mühle, 600 Milch, 700 Elektronik, 800 Front, 900 Normteile).
- Werkstoffkürzel: PA66-GF30 (Polyamid, 30 % Glasfaser), POM (Polyoxymethylen), PP (Polypropylen), ABS, PC, EPDM/FKM/Silikon (Elastomere), EN AC-46000 (Alu-Druckguss), 1.4301 (Edelstahl), DC01 verzinkt (Stahlblech), CuZn39Pb3 (Messing).

---

## 0. Hüllmaße und Bauräume

| Baugruppe | Bauteil | Hauptmaße in mm | Werkstoff | Details | Anzahl |
|---|---|---|---|---|---|
| Gehäuse gesamt | Hülle | B 240 × H 345 × T 430 (x −120…120, y 0…345, z −215…215) | ABS, verzinktes Stahlblech | Kanten gerundet R ≥ 3 mm | 1 |
| Bauräume | Zonen laut KONZEPT | Tank x[−116,−56] y[40,320] z[−150,160]; Pumpe/Ventile x[−50,0] y[20,110] z[−200,−60]; Thermik x[−50,60] y[110,260] z[−205,−40]; Brühgruppe x[10,116] y[60,250] z[−40,120]; Mühle x[−50,60] y[255,345] z[−60,170]; Milchbehälter x[125,215] y[0,190] z[40,190]; Elektronik x[60,116] y[20,250] z[−210,−45]; Bedienfeld x[−116,116] y[270,340] z[150,215]; Auslauf x[−40,40] y[90,240] z[130,215]; Schale/Trester x[−116,116] y[0,90] z[−40,215] | — | Bauteile dürfen nicht in fremde Zonen ragen (Leitungen ausgenommen) | — |

---

## 1. Gehäuse (housing, Nr. 100)

| Bauteil | Hauptmaße in mm | Werkstoff | Details zur Modellierung | Anzahl |
|---|---|---|---|---|
| 101 Chassis-Rahmen | L-Profil 30 × 30 × 1,5, Länge 430 (Längsträger), 240 (Querträger), Gesamt 240 × 345 × 430 | DC01 verzinkt, 1,5 mm | Bohrungen Ø 4,5 im Raster 20 mm; Schlitze für Schrauben M4; Profilecken mit Radius 2 | 4 Längs- + 3 Querträger |
| 102 Bodenwanne | 240 × 430 × 30, Wand 2,5 | ABS | Ablaufmulde, Versteifungsrippen h 15, Bohrungen Ø 4,5 für Chassis, Kabeldurchführung Ø 25 | 1 |
| 103 Seitenschale links | 345 × 430 × 2,5 | ABS | Befestigungslaschen mit Bohrung Ø 4,2, Rastnasen 12 × 6, Lüftungsschlitze 2 × 40 × 6 | 1 |
| 104 Seitenschale rechts | 345 × 430 × 2,5 | ABS | Spiegel zu 103, Ausschnitt für Servicetür und Milchschlauchdurchführung Ø 16 | 1 |
| 105 Rückwand | 240 × 345 × 2,5 | ABS | Kaltgeräte-Ausschnitt 30 × 22 (Elektronik), Lüftungsgitter 180 × 40, Abstandsnasen 8 mm | 1 |
| 106 Deckel | 240 × 90 × 430, Wand 2,5 | ABS (Gehäusedeckel) | Verschraubung zu Chassis über 6 Durchzüge Ø 4,5, Ausschnitt Mühlentrichter Ø 120 mm, Tassenwärmer-Aussparung 200 × 300 | 1 |
| 107 Tassenwärmer | 200 × 300 × 1,5 | Aluminium-Blech EN AW-5005 | Auflage mit Versteifungssicke, Silikonheizmatte 24 V / 50 W aufgeklebt, 4 Befestigungslaschen Ø 4,2 | 1 |
| 108 Servicetür rechts | 300 × 250 × 2,5 | ABS | Scharnierzapfen Ø 6 oben/unten, Dichtnut 2 × 2, Rastverschluss mit Federzunge, Griffmulde 60 × 15 | 1 |
| 109 Fuß | Ø 28 × 12 (Gummiteil), Gewindestift M6 × 12 | TPE (Shore 60) + Stahl verzinkt | Gummiteil mit Senkung für Gewindestift, Rutschhemmung | 4 |
| 110 Gehäusedeckel-Halter (Clip) | 30 × 12 × 8 | POM | Rastnasen, Eingriff 4 mm in Rahmen | 6 |
| 111 Lüftungsgitter Rückwand | 180 × 40 × 2,5 | ABS | Schlitze 3 × 20, Steg 1,5 | 1 |
| 112 Dichtung Servicetür | Profil 4 × 3 (Umfang ca. 1,1 m) | EPDM Shore 50 | Klebe- oder Klemmprofil | 1 |

---

## 2. Wasser (water, Nr. 200)

| Bauteil | Hauptmaße in mm | Werkstoff | Details zur Modellierung | Anzahl |
|---|---|---|---|---|
| 201 Wassertank 1,8 l (Körper) | 58 × 265 × 140 (B × H × T), Wand 2,0, Nutzvolumen ca. 1,8 l | PP transparent (Sichtfenster PC) | Schräge Schulter oben, Füllmarkierungen MIN/MAX erhaben, Griffmulde, Aufnahme für Filterpatrone, Standfläche mit Ablauf-Ø 10 | 1 |
| 202 Tankdeckel | 62 × 40 × 140, Wand 2,5 | ABS | Dichtlippe am Tankhals (O-Ring 25 × 2,5), Bajonett- oder Rast-Verschluss, Einfüllöffnung 60 × 25 | 1 |
| 203 Tankgriff | 60 × 40 × 35 (Ausladung 25) | ABS | Greifmulde 60 × 22 mm, Scharnierzapfen Ø 5 | 1 |
| 204 Filterpatrone | Ø 28 × 55, Wand 1,5 | PP (Körper), Ionenharz/Aktivkohle-Füllung | Kopfplatte mit Ø 4 Stutzen-Dichtung, Kunststoff-Rippen für Stabilität, Filterkappe mit Griff, Einsetzmarkierung | 1 |
| 205 Schwimmer | Ø 25 × 35, Wand 1,2 | PP | Hohlkörper, Aufnahme Magnet Ø 6 × 3 (NdFeB), Führungsnasen für Schiene | 1 |
| 206 Magnet Reed-Schwimmer | Ø 6 × 3 | NdFeB, vernickelt | eingeklebt im Schwimmer | 1 |
| 207 Reed-Kontakt | Länge 22, Ø 3,5 | Glas/Kontakt, Gehäuse PBT | Im Tank-Bodenbereich, 2 Kabel 0,25 mm² | 1 |
| 208 Tankventil (Auslass) | Ø 14 × 22, Anschluss Ø 6 (Push-In) | POM (Körper), EPDM (Dichtung) | Rückhaltekugel Ø 6, Feder Ø 8 × 0,5 | 1 |
| 209 Flowmeter (Turbine) | 32 × 26 × 22 (Gehäuse) | PA66-GF30 (Gehäuse), POM (Rotor) | 3 Stutzen: Eingang und Ausgang Ø 6 (Außen-Ø für Silikon 6×3) sowie Bypass-Stutzen Ø 4; Turbine Ø 12 mit 6 Flügeln; Hallsensor-Aufnahme; Rippen zur Versteifung | 1 |
| 210 Vibrationspumpe (Gesamt) | 85 × 52 × 60, Gewicht ca. 320 g | Gehäuse PA66-GF30 | Spule-Gehäuse Ø 38 × 52, Anker, Messingkopf, Gummilager (4×), Anschlüsse Ein-/Auslass Ø 6 Push-In | 1 |
| 211 Pumpenspule | Ø 38 × 52 Spulenkörper, Drahtlack Ø 0,4, ca. 600 Windungen | Kupferlackdraht, PA66 Körper | Klemmen 2 × Faston 6,3 | 1 |
| 212 Pumpenanker | Ø 12 × 40 | Weicheisen, verzinkt/vernickelt | Federaufnahme, Hubbegrenzung | 1 |
| 213 Messingkopf Pumpe | Ø 20 × 25 | CuZn39Pb3 | Dichtfläche Stirnseite, Ventilsitz Ø 6, M4-Befestigungsflansch | 1 |
| 214 Gummilager Pumpe | Ø 12 × 8, Bohrung Ø 4,5 | EPDM Shore 50 | Entkopplung der Vibration, Stahlhülse Ø 10 × 8 innen | 4 |
| 215 Entstördiode | Ø 5 × 10 (Bauteil), Kabel 2×0,75 | Silizium-Diode (1N4007-Typ), Schrumpfschlauch | parallel zur Pumpenspule, Polung markieren | 1 |
| 216 Rückschlagventil | Ø 14 × 22, Anschlüsse Ø 6 Push-In | POM, Kugel Ø 6 aus Edelstahl (1.4401) | Ventilsitz Ø 4, Feder Ø 6 × 0,3 | 1 |
| 217 OPV (Überdruckventil) | Ø 12 × 35, Gewinde G 1/8, Sechskant SW 10 | CuZn39Pb3 (Messing) | Einstellschraube mit Gegenmutter, Federkraft auf ca. 15 bar, Dichtung Cu-Ring 10 × 14 × 1,5, Auslass Ø 4 zum Ablauf | 1 |
| 218 Drucksensor | Ø 14 × 25, Gewinde G 1/8, Messbereich 0–25 bar | Edelstahl (Membran 1.4305), Gehäuse PA66 | Stecker 3-polig Rastermaß 2,54, Signal 0,5–4,5 V ratiometrisch | 1 |
| 219 Dichtung G 1/8 | Ø 14 × 1,5 | Cu oder EPDM | Unter Drucksensor und OPV | 2 |
| 220 Schwimmerschiene | 110 × 6 × 4 | PA66 | Führungsschiene im Tank für Schwimmer, Endanschläge | 1 |
| 221 Wasserfilter-Halter | Ø 34 × 15 | PP | Einrastkante, Ring zur Tankwand | 1 |

---

## 3. Thermik (thermal, Nr. 300)

| Bauteil | Hauptmaße in mm | Werkstoff | Details zur Modellierung | Anzahl |
|---|---|---|---|---|
| 301 Kaffee-Thermoblock (Körper) | 92 × 58 × 48 | EN AC-46000 (Druckguss) | Eingegossene Edelstahl-Wasserwendel, Heizpatronen-Bohrung Ø 8,2 × 95 tief, Aufnahme NTC M4, Befestigungslaschen M4 mit Ø 4,5, Einlass/Auslass G 1/8 | 1 |
| 302 Wasserwendel (Edelstahl) | Rohr Außen-Ø 6, Wand 1,0, gewickelt auf Ø 36, Länge gestreckt ca. 1,2 m | 1.4301 | Eingegossen in Thermoblock, 14 Windungen, Steigung 6 | 1 |
| 303 Heizpatrone Kaffee | Ø 8 × 110, aktive Länge 90 | Edelstahl 1.4841, MgO-Füllung | 1300 W bei 230 V, Anschlusslitze 1,5 mm² mit Silikon-Isolation, Kabelauslass 25 | 1 |
| 304 NTC-Temperaturfühler | Ø 4 × 6, Gewindestift M4 | Keramik (NTC 10 kΩ) im Edelstahlhülse | Anliegend an Thermoblock | 1 |
| 305 Thermosicherung (Klixon-Typ, 145 °C) | Ø 8 × 18 | Kunststoff/Metallschalter, Schutzgehäuse | Auf Thermoblock montiert, Anschlussfahnen 6,3 | 1 |
| 306 Dampf-Thermoblock | 62 × 52 × 52 | EN AC-46000 | Heizpatronen-Bohrung Ø 8,2 × 80, Dampfauslass G 1/8, Wasserzulauf Push-In 6 | 1 |
| 307 Dampf-Heizpatrone | Ø 8 × 90, aktiv 75 | Edelstahl 1.4841, 800 W/230 V | Kabellitze 1,5 mm² | 1 |
| 308 Dampf-Temperaturfühler (NTC) | Ø 4 × 6 | Keramik NTC 10 kΩ | Eingebettet in Thermoblock | 1 |
| 309 Dampfthermostat (Sicherung) | Ø 10 × 22 | Metall/Kunststoff | Sicherheitsabschaltung 160 °C | 1 |
| 310 3/2-Wege-Magnetventil (Dampf/Brühwasser) | 40 × 32 × 36 (ohne Anschlüsse), Spule 24 V DC, 6 W | PA66 Gehäuse, Messing Körper | Anschlüsse 1 IN + 2 OUT Push-In 4/6 mm, Spulenmantel Ø 26, Kabel 2×0,5 | 1 |
| 311 Drainageventil | 36 × 30 × 30 | PA66 Gehäuse, EPDM Dichtung | 2/2-Wege, 24 V DC, Anschluss Push-In 6 mm, Ablauf zu drain.tray | 1 |
| 312 Dampf-/Milchventil | 36 × 32 × 32 | PA66 Gehäuse, Messing Körper | 2/2-Wege, 24 V DC, Anschlüsse Push-In 6 mm | 1 |
| 313 Silikonschlauch Wasser (Pumpe→Flowmeter) | Ø 6×3, Länge ca. 120 | Silikon (VMQ) | Schlauchschelle an beiden Enden, Biegeradius ≥ 15 | 1 |
| 314 Silikonschlauch Flowmeter→Thermoblock | Ø 6×3, Länge ca. 180 | Silikon (VMQ) | Schlauchschelle an beiden Enden | 1 |
| 315 Silikonschlauch Thermoblock→Brühgruppe | Ø 6×3, Länge ca. 250 | Silikon (VMQ) | Durch Rahmendurchführung Ø 12, Schlauchschellen | 1 |
| 316 PTFE-Schlauch Dampfleitung | Ø 4×2, Länge ca. 200 | PTFE, Hitzebeständig 260 °C | Im Bogen mit Mindestradius 20, Push-In 4 mm | 1 |
| 317 PTFE-Schlauch Ventil→Auslass | Ø 4×2, Länge ca. 150 | PTFE | Push-In 4 mm an 3/2-Ventil | 1 |
| 318 Ohrklemme (Schlauchschelle) | Ø 6–8 mm Schlauch, Klemmbereich 8–10 | Edelstahl 1.4301 | Klemmohr mit Zange angebracht, Zangenöffnung | 14 |
| 319 Push-In-Verbinder 6 mm | Ø 6 × 20 (Außen-Ø Anschlussteil G 1/8) | POM/Messing vernickelt | Rückhalte-Clip Schaltbar, Dichtring EPDM | 8 |
| 320 Push-In-Verbinder 4 mm | Ø 4 × 18 | POM | Für PTFE-Schläuche | 4 |
| 321 Halterung Thermik | 110 × 60 × 3 | Stahlblech verzinkt | Trägerplatte mit Abstandsbolzen M4 | 1 |

---

## 4. Entnehmbare Brühgruppe (brewgroup, Nr. 400)

| Bauteil | Hauptmaße in mm | Werkstoff | Details zur Modellierung | Anzahl |
|---|---|---|---|---|
| 401 Brühkammer | Außen-Ø 46, Innen-Ø 40,0, Länge 58, Wand 3,0 | PA66-GF30 oder Edelstahl 1.4301 (Ausführung „Kunststoff“) | Innenradius R 1 zu Kammerboden, Führungsnut für Oberkolben, Rastnasen am Außenring, Halterung für Brühgruppe | 1 |
| 402 Oberkolben (Kolben oben) | Ø 39,5, Höhe 22 | POM | Aufnahme Duschsieb, Ringnut für O-Ring 33,0 × 2,5, Stift für Kurbel Ø 4 | 1 |
| 403 Unterkolben | Ø 39,5, Höhe 28 | POM | Ringnut für O-Ring 33,0 × 2,5, Stempelauflage für Brühkammerboden | 1 |
| 404 Duschsieb oben | Ø 38, Dicke 1,5 | 1.4301 | Lochbild: 3 Ringe, insgesamt ca. 52 Löcher Ø 1,0, Teilung ca. 3,5 | 1 |
| 405 Duschsieb unten (Auslassfilter) | Ø 38, Dicke 1,2 | 1.4301 | Löcher Ø 0,8, 37 Stück, Pressfit in Unterkolben | 1 |
| 406 O-Ring Oberkolben (ISO 3601) | 33,0 × 2,5 | FKM oder EPDM Shore 70 | Sitz in Nut Ø 39,5 | 1 |
| 407 O-Ring Unterkolben (ISO 3601) | 33,0 × 2,5 | FKM oder EPDM Shore 70 | Dichtung zur Brühkammer | 1 |
| 408 O-Ring Brühkammer-Verschluss (ISO 3601) | 22,0 × 2,0 | EPDM | Dichtung Auslassrohr | 1 |
| 409 Kurbelscheibe | Ø 90 × 8, Bohrung Ø 8 | PA66-GF30 mit Stahlnabe | Zahnkranz Modul 1,0, Z = 36, Kurbelzapfen Ø 6 × 12, Gewindestift M3 | 1 |
| 410 Antriebszahnrad Motor | Modul 1,0, Z = 12, Breite 8 | POM | auf Motorwelle Ø 4 mit Abflachung | 1 |
| 411 Zahnradkette/Zwischenzahnrad | Modul 1,0, Z = 24, Breite 8 | POM | Lagerachse Ø 5 | 1 |
| 412 Führungsbahn links | 60 × 6 × 4 | PA66 | Führt Oberkolben im Rahmen, Gleitfläche poliert | 1 |
| 413 Führungsbahn rechts | 60 × 6 × 4 | PA66 | Spiegel zu 412 | 1 |
| 414 Druckfeder Brühgruppe | Außen-Ø 12, Draht 1,2, Länge 40, ca. 8 Windungen | Federstahl (ISO 2045-Typ) | Drückt Oberkolben in Ausgangslage | 1 |
| 415 Federstahl Abstreifer-Feder | Außen-Ø 8, Draht 0,8, Länge 18 | Federstahl | Positioniert Abstreifer | 2 |
| 416 Abstreifer (Puckabstreifer) | 45 × 14 × 6 | POM oder Silikon | Schiebt Trester von Brühkammer in Auswurfschacht | 1 |
| 417 Crema-Ventil (Auslassventil) | Ø 8 × 20 | PA66, Messing-Kegel Ø 6 | Feder Ø 5 × 0,5, Kegelsitz 45° | 1 |
| 418 Auslassrohr Brühgruppe | Außen-Ø 6, Innen-Ø 4, Länge 40 | 1.4301 | Verbindet Brühkammer mit Auslauf, Push-In 4 mm | 1 |
| 419 Brühgruppen-Rahmen (Grundkörper) | 100 × 120 × 110 | PA66-GF30 | Führungsrippen, Rasthaken, Aufnahmenut Entnahmehebel, Kodierung | 1 |
| 420 Entnahmehebel | 90 × 25 × 15 | PA66-GF30 | Griffmulde, Rastnase in Maschine, Bolzen Ø 5 | 1 |
| 421 Mikroschalter (Brühgruppe) | 20 × 10 × 6 | Kunststoff, Kontakt Silber | Schließer, Stellweg 1,5, Anschluss Faston 6,3 | 1 |
| 422 Getriebemotor Brühgruppe | Ø 37 × 72 (Motor), Getriebe 1:100 | Stahl, Kunststoff-Getriebe | 24 V DC, Abtrieb ca. 60 min⁻¹, Kabel 2×0,5 | 1 |
| 423 Motorhalter Brühgruppe | 60 × 40 × 2 | Stahlblech verzinkt | Gummilager M4 | 1 |
| 424 Silikonschlauch Brühgruppe Eingang | Ø 6×3, Länge ca. 60 | Silikon | Schlauchschelle, Anschluss brew.water.in | 1 |
| 425 Kugellager Kurbelwelle | Ø 8 × 22 × 7 | Stahl, verzinkt | Gleitlager in Rahmen (Alternative Bronzebuchse Ø 8 × 6) | 2 |

---

## 5. Mühle (grinder, Nr. 500)

| Bauteil | Hauptmaße in mm | Werkstoff | Details zur Modellierung | Anzahl |
|---|---|---|---|---|
| 501 Bohnenbehälter | Ø 105 × 120 (Außen), Nennvolumen 250 g Bohnen, ragt 30 über Hülle | PC transparent | Aromadeckel-Aufnahme, Schultern Radius 8, Griffmulde, Mitnehmerflügel | 1 |
| 502 Aromadeckel | Ø 110 × 15 | ABS | Dichtlippe, Rastnase, Griffmulde | 1 |
| 503 Bohnenschieber (Schieberdichtung) | 55 × 10 × 4 | POM | Verschließt Mühleneinlass im Zug | 1 |
| 504 Außenring Kegelmahlwerk | Außen-Ø 55, Innen-Ø 42, Höhe 24 | 1.2379 Werkzeugstahl gehärtet | Ring mit 22 Schneiden, Mahlspalt-Einstellung | 1 |
| 505 Innenkegel (Mahlkegel) | Basis-Ø 38, Kegelhöhe 22, Spitzen-Ø 12 | 1.2379 gehärtet | 16 Schneiden, Bohrung Ø 8, Vierkant-Nabe SW 6 | 1 |
| 506 Mahlgrad-Verstellring | Ø 75 × 15 | PA66-GF30 | Zahnrad-Eingriff mit Stellmotor, 30 Rastpositionen | 1 |
| 507 Mahlgrad-Stellmotor | Ø 25 × 42, Getriebe 1:200 | Stahl/POM Getriebe | 24 V DC, Stellweg ca. 1,5 mm über Gewindespindel M6 | 1 |
| 508 Mahlmotor | Ø 65 × 120 (Motor), Länge 170 mit Getriebe | Stahl, Alu-Lagerschild | 24 V DC, ca. 1.500 min⁻¹ Abtrieb nach Getriebe, Stecker 2-polig Rastermaß 2,54 | 1 |
| 509 Schneckengetriebe (Mahlmotor) | Schnecke Ø 14, Schneckenrad Modul 1,5, Z = 30, Breite 14 | PA66 / Stahl | Übersetzung 1:30, Lager Ø 6 | 1 |
| 510 Mehlschacht (Dosierschacht) | 60 × 55 × 40, Wand 2,0 | PA66-GF30 | Auslauf Ø 36 zur Brühkammer, Anschlussflansch Schraube M4 | 1 |
| 511 Dosierklappe | 40 × 20 × 3 | POM | Schieber mit Rastung, Öffnungsweg 25 | 1 |
| 512 Pulverschacht | Ø 36 × 90 | PA66 | Führt Pulver zur Brühgruppe, Länge 90, Rippen 4 | 1 |
| 513 Dosierbohrung (Pulverschacht) | Ø 12 | — | Einstellung Dosiermenge | 1 |
| 514 Gleichstrom-Mahlmotor-Steuerung (Hall-Sensor Mahlgrad) | 30 × 10 × 5 | Kunststoff | Positionsrückmeldung Verstellring | 1 |
| 515 Mahlwerkgehäuse (Rahmen) | 120 × 140 × 115 | PA66-GF30 | Aufnahme Kegelmahlwerk, Befestigung Mühlenmotor, Rippen | 1 |
| 516 Trichterdeckel | Ø 120 × 25 | PC transparent | Schutz vor Bohnen-Verschütten | 1 |

---

## 6. Milchsystem (milk, Nr. 600)

| Bauteil | Hauptmaße in mm | Werkstoff | Details zur Modellierung | Anzahl |
|---|---|---|---|---|
| 601 Milchbehälter (Körper) | Ø 88 × 120 (Außen), Nutzvolumen 0,5 l, Wand 2,0 | PP transparent | Henkel an Seite 26 × 40, Markierungen 0,25/0,5 l, Schulter, Deckelauflage | 1 |
| 602 Milchbehälter-Deckel | Ø 92 × 20 | ABS | Dichtung O-Ring 80 × 2,5, Ansaugrohr-Durchführung Ø 8, Rast-Verschluss 2 Nasen | 1 |
| 603 Ansaugrohr Milch | Außen-Ø 8, Innen-Ø 5, Länge 220 | PP (Starr-Rohr) | Tauchrohr im Behälter bis Boden, 2 Rastnasen am Deckel | 1 |
| 604 Milchschlauch | Ø 8×4, Länge ca. 900 | Silikon (VMQ) Lebensmittelqualität | Schlauchschellen und Push-In 6 mm an beiden Enden, Verlegung entlang Rückwand, Radius ≥ 25 | 1 |
| 605 Venturi-Aufschäumer (Gehäuse) | Außen-Ø 14 × 45 | PA66 oder PP | Mischkammer Ø 6, Düse Ø 0,8 mm, Lufteinlass Ø 1,5, Gewinde-Auslauf | 1 |
| 606 Luftregelventil (Drehventil) | Ø 16 × 22, Drehknopf Ø 14 | POM Körper, Dichtring EPDM | Stellbereich 0–90 °, Luftbohrung Ø 2,5 | 1 |
| 607 Milchventil (Saugventil) | Ø 36 × 36 | PA66 Gehäuse, Magnetspule 24 V | 2/2 Wege, Anschlüsse Push-In 6 mm | 1 |
| 608 Dampf-Ventil Milch | siehe 312 | — | Erzeugt Dampfstrahl, Mischung mit Milch | 1 |
| 609 Milch-Sensor (Durchfluss/Präsenz) | Ø 10 × 35 | PP + IR-LED | Erkennt Milchfluss im Schlauch | 1 |
| 610 Milchanschlussstutzen (Maschine) | Ø 16 × 25 | PA66, Dichtring EPDM | Durchführung in Seitenschale Ø 16, Gewinde M14 × 1 | 1 |
| 611 Schlauchklemme Milch | Ø 8–10 Schlauch | Edelstahl 1.4301 | Ohrklemme mit 2 Mal Klemmung | 4 |

---

## 7. Elektronik (electronics, Nr. 700)

| Bauteil | Hauptmaße in mm | Werkstoff | Details zur Modellierung | Anzahl |
|---|---|---|---|---|
| 701 Netzteilplatine | 110 × 60 × 1,6, Bauteilhöhe max. 25 | FR4 mit Kupferkaschierung 35 µm | Schaltnetzteil 24 V / 5 V, Bohrungen M3 (4×), Kühlkörper 30 × 20 × 15, Lötpunkte | 1 |
| 702 Steuerplatine (MCU-Board) | 150 × 100 × 1,6 | FR4 | MCU QFP-64 (Gehäuse 10 × 10 mm, Pitch 0,5), Quarz 8 MHz (HC-49), Elkos, Stecker 2,54 mm | 1 |
| 703 MCU QFP-64 | 14 × 14 × 1,4 | Kunststoff-Gehäuse mit Anschlüssen Pitch 0,5 | Quad-Flat-Package mit 64 Beinen | 1 |
| 704 Relais (Heizung, 230 V) | 29 × 12 × 15 | Gehäuse PBT, Kontakte Silber-Legierung | 24 V Spule, Schaltleistung 16 A/250 V AC, Rastermaß 5 mm | 4 |
| 705 TRIAC (Heizleistung) | TO-220, 10 × 15 × 4,5 | Kunststoffgehäuse, Cu-Lead | BTA16-Typ, Isolierung mit Glimmer-Scheibe und Schraube M3 | 2 |
| 706 Kühlkörper (TRIAC) | 30 × 20 × 15, Rippen 8 × 1,5 | Aluminium EN AW-6063 | Befestigung M3 mit Mutter, Wärmeleitpaste | 1 |
| 707 Elko 470 µF/35 V | Ø 10 × 20 | Aluminium-Elektrolyt | Radialbauform, Rastermaß 5 | 4 |
| 708 Elko 1000 µF/10 V | Ø 8 × 15 | Aluminium-Elektrolyt | Netzteil-Glättung | 2 |
| 709 Steckverbinder Rastermaß 2,54 | 10 × 5 × 8 (2–12 Pins) | PA66 Gehäuse, Messing-Kontakte | Verriegelung, Kodierung | 22 |
| 710 Lüfter 60 mm | 60 × 60 × 25, 24 V DC, ca. 0,1 A | Kunststoff-Rahmen, PBT-Flügel | Luftstrom 20 m³/h, Befestigung 4 × M4 an 50 mm Raster, Gitter | 1 |
| 711 EMV-Filter | 60 × 40 × 30 | Stahl verzinkt | Netzfilter mit X-/Y-Kondensatoren und Drossel, Anschlüsse Faston 6,3 | 1 |
| 712 Kaltgerätebuchse C14 | Ausschnitt 30 × 22, Gehäuse 38 × 30 × 25 | PA66 mit Metallkontakten | 10 A/250 V, Sicherungshalter integriert | 1 |
| 713 Netzschalter | Ausschnitt 30 × 22, Gehäuse 32 × 25 × 25 | PA66 | 2-polig, 16 A, Tastenhöhe 8 | 1 |
| 714 Netzkabel 230 V | 3 × 1,5 mm² (braun, blau, gelb-grün), Länge ca. 1.800 | PVC H05VV-F | Stecker Schuko oder C13, Zugentlastung | 1 |
| 715 Heizkabel 230 V | 3 × 2,5 mm² (braun, blau, gelb-grün), Länge ca. 350 | Silikon-Leitung | Zu Heizpatronen und Thermoblock | 3 |
| 716 24-V-Leitung Pumpe/Motoren | 2 × 0,75 mm² (rot, schwarz), Länge ca. 250 | PVC | Steckverbinder 2,54 mm an Pumpe, Ventilen, Motoren | 8 |
| 717 Signalleitung Sensoren | 4 × 0,25 mm² (weiß, grün, gelb, braun), Länge ca. 200 | PVC | Gemeinsamer Kabelbaum, Schirm bei Flowmeter | 6 |
| 718 Kabelbinder | 2,5 × 100 mm (und 3,6 × 200 mm) | PA66 | Zugfest 50 N, am Kabelbaum verteilt | 30 |
| 719 Schrumpfschlauch | Ø 4 bis 8, Länge 30 mm | PE-Schrumpf | Isolierung Lötstellen | 20 |
| 720 Faston-Stecker 6,3 mm | Breite 6,3 × 0,8 Blech, Länge 18 | Messing verzinnt | Flachstecker für Heizung, Pumpe, Schalter | 20 |
| 721 Erdungsfahne | 20 × 8 × 1 | Stahl verzinkt | Schutzleiteranschluss an Chassis | 4 |
| 722 Kabelbaum-Halter | 25 × 15 × 10 | PA66 | Befestigung an Chassis über Schraube M3 | 8 |

---

## 8. Front (front, Nr. 800)

| Bauteil | Hauptmaße in mm | Werkstoff | Details zur Modellierung | Anzahl |
|---|---|---|---|---|
| 801 Bedienfeld (Rahmen) | 224 × 66 × 6 (geneigt ca. 15 °) | ABS mit Hochglanz-Lack | Rahmen mit Radius 3, Ausschnitt TFT 84 × 62, Ausschnitte für Tasten | 1 |
| 802 Schutzscheibe (Frontglas) | 224 × 66 × 2,0 | PMMA (Acryl) | Klebung auf Rahmen, Sichtfenster | 1 |
| 803 TFT-Display 3,5" | Modul 84 × 62 × 5, aktiver Bereich 70 × 52,5 | LCD mit Glas | Flachkabel 0,5 mm Pitch 40-polig, Befestigung 4× M2 | 1 |
| 804 UI-Platine | 120 × 60 × 1,2 | FR4 | Kapazitive Tasten (Elektrodenfläche 12 × 12), LED-Hinterleuchtung, Steckverbinder | 1 |
| 805 Kapazitive Taste | 12 × 12 × 1,5 | Leitfläche Cu, Abdeckung PET | Positionen auf UI-Platine | 4 |
| 806 Drehdrücksteller | Ø 30 × 20 (Knopf), Achse Ø 6 | PA66, Rändelung 24 Rippen | Drehen und Drücken, Encoder-Platine | 1 |
| 807 Kombi-Auslauf (Körper) | 80 × 120 × 60 | PA66-GF30 | Führungsnuten für Höhenverstellung, Aufnahme Düsen, Gewindestift M4 | 1 |
| 808 Kaffeeauslauf (Düse) | Ø 14 × 30, Auslauf 2 × Ø 4 | PA66 | Zwei Ausläufe für Doppelbezug, Anbindung an Auslassrohr 418 | 1 |
| 809 Milchauslauf (Steigrohr) | Ø 6 × 4, Länge 90 | 1.4301 | Mündung mit Schrägschnitt, Anschluss an Venturi 605 | 1 |
| 810 Höhenverstellung Auslauf | Führungsschiene 120 × 12 × 6, Zahnstange M1 | PA66 | Verstellbereich 70–140 mm, 6 Rastungen | 1 |
| 811 Abtropfschale | 220 × 40 × 150 | ABS | Wannenboden mit Gefälle 2 %, Seitenwände 25 hoch, Bohrungen für Ablauf Ø 8 | 1 |
| 812 Abtropfgitter | 220 × 10 × 150 | ABS | Stege 4 × 4 mm, Abstand 10, Stege mit Flanke | 1 |
| 813 Schwimmer Abtropfschale (Fahne) | Ø 20 × 30 | PP mit rotem Einsatz | Schwimmer zur Füllstandsmeldung, Sensor-Magnet | 1 |
| 814 Tresterbehälter | 120 × 100 × 130 | ABS | Puck-Rutsche aus Abstreifer 416, Auswurfkanten, Griffmulde, Kapazität ca. 12 Pucks | 1 |
| 815 Tassenabstellung (Gitter) | 220 × 14 × 140 | ABS/Stahl verzinkt | Gitterstäbe Ø 6, Auflage für Tassen Ø 80 | 1 |
| 816 Frontblende (Gehäuseabdeckung) | 240 × 70 × 2,5 | ABS | Anschluss an Gehäuse, Dichtung zu Bedienfeld | 1 |
| 817 Blende Auslauf | 80 × 20 × 2,5 | ABS | Kantenradius 2 | 1 |

---

## 9. Normteile (Nr. 900)

Alle Maße nach den genannten Normen; Richtwerte, für die Modellierung ausreichend. Torx-Größen nach ISO 10664 bzw. Herstellerdatenblatt.

| Bauteil | Hauptmaße in mm | Werkstoff | Details zur Modellierung | Anzahl |
|---|---|---|---|---|
| 901 Torx-Schraube ISO 14580 M2,5 × 8 | Kopf-Ø 4,5, Kopfhöhe 1,7, Torx T8, Länge 8 | Stahl verzinkt, blau passiviert | Gewinde Steigung 0,45, Kopfrundung | 10 |
| 902 Torx-Schraube ISO 14580 M3 × 10 | Kopf-Ø 5,5, Kopfhöhe 2,0, Torx T10, Länge 10 | Stahl verzinkt | Gewindesteigung 0,5, Schaftbohrung | 36 |
| 903 Torx-Schraube ISO 14580 M3 × 16 | Kopf-Ø 5,5, Kopfhöhe 2,0, Torx T10, Länge 16 | Stahl verzinkt | Für Seitenschalen-Verschraubung | 12 |
| 904 Torx-Schraube ISO 14580 M4 × 12 | Kopf-Ø 7,0, Kopfhöhe 2,8, Torx T20, Länge 12 | Stahl verzinkt | Chassis-Verschraubung, Gewinde-Auszug | 8 |
| 905 Torx-Schraube ISO 14580 M4 × 20 | Kopf-Ø 7,0, Kopfhöhe 2,8, Torx T20, Länge 20 | Stahl verzinkt | Befestigung Thermoblock und Lagerböcke | 6 |
| 906 Blechschraube ST 3,5 × 16 (ISO 1479 Typ) | Kopf-Ø 6,5, Kopfhöhe 2,4, Schaft Ø 3,5, Länge 16 | Stahl gehärtet, verzinkt | Gewindeformend, Spitze Bohrung Ø 2,9 | 24 |
| 907 Blechschraube ST 2,9 × 9,5 | Kopf-Ø 5,6, Schaft Ø 2,9, Länge 9,5 | Stahl gehärtet | Platinen-Befestigung an Kunststoff (Ansatzbohrung Ø 2,5) | 12 |
| 908 Sechskantmutter ISO 4032 M3 | m 2,4, s 5,5 | Stahl verzinkt | Gegen Lösen mit Federring | 16 |
| 909 Sechskantmutter ISO 4032 M4 | m 3,2, s 7 | Stahl verzinkt | Thermoblock, Brühgruppen-Schraubverbindung | 10 |
| 910 Sechskantmutter ISO 4032 M5 | m 4,7, s 8 | Stahl verzinkt | Füße und Chassis-Halter | 4 |
| 911 Scheibe ISO 7089 M3 | d1 3,2, d2 6,0, h 0,5 | Stahl verzinkt | Unter Schrauben M3 | 30 |
| 912 Scheibe ISO 7089 M4 | d1 4,3, d2 8,0, h 0,8 | Stahl verzinkt | Unter Torx-Schrauben M4 | 14 |
| 913 Scheibe ISO 7089 M5 | d1 5,3, d2 10,0, h 1,0 | Stahl verzinkt | Füße und Chassis | 4 |
| 914 O-Ring ISO 3601 33,0 × 2,5 | Innen-Ø 33,0, Schnur 2,5 | FKM oder EPDM | Brühgruppe Kolben | 2 |
| 915 O-Ring ISO 3601 22,0 × 2,0 | Innen-Ø 22,0, Schnur 2,0 | EPDM | Auslassrohr | 1 |
| 916 O-Ring ISO 3601 25,0 × 2,5 | Innen-Ø 25,0, Schnur 2,5 | EPDM | Tankhals | 1 |
| 917 O-Ring ISO 3601 80,0 × 2,5 | Innen-Ø 80,0, Schnur 2,5 | EPDM Lebensmittelqualität | Milchbehälter-Deckel | 1 |
| 918 O-Ring 1,78 × 3,0 (Schnur 1,78) | Innen-Ø 3,0, Schnur 1,78 | EPDM | Push-In-Anschlüsse | 10 |
| 919 Druckfeder D 8 × 0,8 × 15 | Außen-Ø 8, Draht 0,8, Länge 15 | Federstahl | Ventilrückstellung, Crema-Ventil | 4 |
| 920 Druckfeder D 12 × 1,2 × 40 | Außen-Ø 12, Draht 1,2, Länge 40 | Federstahl | Brühgruppen-Rückstellung | 1 |
| 921 Druckfeder D 6 × 0,3 × 10 | Außen-Ø 6, Draht 0,3, Länge 10 | Federstahl Edelstahl | Rückschlagventil-Kugel | 1 |
| 922 Ohrklemme Schlauchschelle 6–8 mm | Klemmbereich 6–8, Breite 8 | Edelstahl 1.4301 | Silikonschläuche 6×3 und 8×4 | 14 |
| 923 Push-In 4 mm (Gerade) | Ø 4 × 20 | POM mit Edelstahl-Halteklip | Für PTFE-Schlauch 4×2 | 8 |
| 924 Push-In 6 mm (Gerade) | Ø 6 × 24 | POM mit Edelstahl-Halteklip | Für Silikonschlauch 6×3 | 12 |
| 925 Faston 6,3 mm Stecker | 6,3 × 0,8, Länge 18 | Messing verzinnt | Ausführung mit Rastnase | 22 |
| 926 Kabelbinder 2,5 × 100 | Breite 2,5, Länge 100 | PA66 | Zugfest 50 N | 40 |
| 927 Kabelbinder 3,6 × 200 | Breite 3,6, Länge 200 | PA66 | Zugfest 120 N | 10 |
| 928 Gummilager Ø 12 × 8 | Außen-Ø 12, Bohrung Ø 4,5, Höhe 8 | EPDM Shore 50 | Pumpe und Motoren | 8 |
| 929 Gewindestift M4 × 6 (ISO 4026) | M4, Länge 6, Schlüsselweite 2,0 | Stahl gehärtet | Fixierung Kurbel, Rad | 6 |
| 930 Gewindestift M3 × 5 (ISO 4026) | M3, Länge 5, Schlüsselweite 1,5 | Stahl gehärtet | Fixierung Kurbelscheibe | 3 |
| 931 Zylinderstift ISO 8734 Ø 4 × 12 | Ø 4 × 12 | Stahl gehärtet | Positionierung Brühgruppe | 4 |

---

## Typische Kennwerte

| Größe | Wert | Bemerkung |
|---|---|---|
| Vibrationspumpe, Maximaldruck | ca. 15 bar | Abgeregelt durch OPV 217 |
| Pumpenförderstrom | ca. 0,3–0,4 l/min bei 9 bar | Kennlinie fällt mit Druck, Flowmeter misst Istwert |
| Pumpenaufnahme | ca. 40–70 W | Spannung 230 V über Gleichrichter, 24 V Variante möglich |
| Kaffee-Heizleistung (Heizpatrone) | ca. 1300 W, 230 V | Schaltung über TRIAC 705 |
| Dampf-Heizleistung | ca. 800–1000 W | Dampfthermoblock 306 |
| Thermoblock-Temperatur Kaffee | 92–96 °C | Regelung PID, NTC 304 |
| Dampf-Temperatur | 140–150 °C (bei ca. 1,2 bar) | Begrenzung durch Thermostat 309 |
| Ventilspannung (3/2-Wege, Milch/Dampf, Drainage) | 24 V DC | Spulenleistung 5–7 W |
| Relais-Spulenspannung | 24 V DC | Schaltleistung 16 A/250 V AC |
| Netzteil-Ausgang | 24 V DC / 5 V DC | Bedarf ca. 120 W in Betrieb |
| Brühmotor Abtrieb | ca. 60 min⁻¹ | Getriebe 1:100, 24 V DC |
| Mahlmotor Drehzahl | ca. 1.500 min⁻¹ (Motor-Abtrieb nach Getriebe) | 24 V DC |
| Mahlgrad-Stellmotor | 24 V DC, Stellweg ca. 1,5 mm | Gewinde M6 |
| Mahlzeit (Dosis 7–14 g) | 8–15 s | Abhängig von Mahlgrad |
| Brühkammer-Innen-Ø | 40 mm (Richtwert 38–42 mm) | Brühkammer 401 |
| Brühkammervolumen (nutzbar, bis Brühstellung) | ca. 15–20 ml | Bei Dosis 7–14 g Puck-Höhe ca. 10–14 mm |
| Dosis Kaffee | 7–14 g | Einstellung über Pulverschacht 512 |
| Crema-Ventil Öffnungsdruck | ca. 1,0–1,5 bar | Feder 419/417 |
| Ausgangsdruck Brühen | ca. 9 bar | Vorgabe Pumpenkennlinie |
| Milchbehälter Nutzvolumen | 0,5 l | Behälter 601 |
| Bohnenbehälter Füllmenge | ca. 250 g | Behälter 501 |
| Tank Nutzvolumen | ca. 1,8 l | Tank 201 |
| Auslaufhöhe (Kombi-Auslauf) | 70–140 mm | Höhenverstellung 810 |
| Tresterbehälter Kapazität | ca. 12 Pucks | Behälter 814 |
