# Domora 1.2 – uporaba

Za pripravo, produkcijo, razvoj, GitHub, kopije in čiščenje baze preberi **OKOLJI-IN-GIT.md**. To je glavno navodilo za novo ureditev. Produkcija uporablja obstoječe podatkovne volumne projekta `domora`, razvoj dobi projekt `domora-razvoj` in svojo bazo.

Privzeti naslovi so produkcija http://localhost:4387, razvoj http://localhost:4388, razvojna e-pošta http://localhost:4389. Dejanski porti so v ločenih `.env`. Porti 3000–3002 ostanejo za druge aplikacije.

Za zagon uporabljaj `scripts/runtime.mjs` v pravilni mapi, da se preverita okolje in veja. `.env` se nikoli ne združuje z Git-om. SMTP produkcije ostane tvoj; razvoj uporablja Mailpit.

## Uporaba aplikacije

### Stroški, prihodki in postavke

V **Moje postavke** ustvari svoje kategorije in podkategorije. Na primer:

- Avto → gorivo, leasing, zavarovanje.
- Dom → elektrika, voda, Nigrad, komunala.
- Nepričakovano → servis ali popravilo.

Začneš z omejenim seznamom splošnih postavk. Lahko jih preimenuješ ali izbrišeš, če še niso v uporabi. Uporabljene postavke ne moreš izbrisati, dokler povezanih vnosov ne premakneš ali odstraniš.

Zneske lahko vneseš z decimalno vejico ali piko. Shranjujejo se kot **cela števila centov**. To prepreči napake pri seštevanju denarja. Valuta je EUR.

Vnos ima status **Plačano / prejeto** ali **Predvideno**. Pregledi porabe in prihodkov štejejo le plačane oziroma prejete vnose. Mesečni preostanek je razlika prihodkov in odhodkov, ne dejansko stanje banke. Prenosov med lastnimi računi ne vnašaj kot prihodek ali odhodek; ta različica nima bančnih računov ali samodejnega bančnega uvoza.

Izbereš lahko mesec, filtriraš postavko in status ter iščeš po nazivu, opombi ali plačniku. CSV izvoz zajame **vse finančne vnose gospodinjstva**, ne samo trenutnega filtra. Datoteka uporablja podpičje, decimalno vejico in UTF-8, zato je primerna za Excel.

Mesečni limit na nadrejeni postavki zajame tudi njene podpostavke. Če določiš limit hkrati na staršu in otroku, sta prikazana kot ločena kontrolna okvirja; limita se ne seštevata v skupen proračun.

### Obveznosti in ponovitve

Predloga je opomnik in bližnjica za vnos. Sama nikoli ne ustvari plačanega stroška ali prejetega prihodka.

- **Fiksni znesek:** npr. kredit, leasing ali naročnina. Pri potrditvi ga še vedno lahko popraviš.
- **Spremenljiv znesek:** npr. plača, elektrika ali voda. Ocena je neobvezna; ob vsaki potrditvi je treba vnesti dejanski znesek. Na kartici je prikazana ocena oziroma zadnji potrjeni znesek.
- **Ponavljanje:** mesečno, letno ali enkratno.
- **Število obrokov skupaj:** npr. 10 mesečnih obrokov zavarovanja. Po desetem potrjenem vnosu se predloga zaključi.
- **Končni datum:** če naslednji rok preseže ta datum, se predloga zaključi. Lahko kombiniraš datum in število obrokov; uporabi se prva dosežena omejitev.
- **Začasno ustavi / nadaljuj:** predloga ostane shranjena, ustavljena se ne prikazuje med prihajajočimi aktivnimi roki.
- **Preskoči ta rok:** rok se premakne brez finančnega vnosa. Ne poveča števila plačanih obrokov. Pri enkratni predlogi jo zaključi brez vnosa.

Primeri: kredit = mesečno, fiksni znesek; plača = mesečno, spremenljiv znesek; zavarovanje = mesečno, 10 obrokov; enkraten letni nakup = enkratno ali letno, kot ustreza.

Pri vsaki predlogi izberi družinskega člana in postavko oziroma vir prihodka. Klik **Zabeleži plačilo** oziroma **Zabeleži prejem** zahteva dejanski znesek in datum; ustvari en vnos ter premakne rok. Isti zahtevek za isto obdobje je zaščiten pred dvojnim knjiženjem. Zamujene roke lahko obdeluješ zaporedoma. Pri 31. januarju sledi zadnji dan februarja, nato znova 31. marec.

Brisanje že nastalega vnosa ne vrne samodejno roka ali števca predloge nazaj. Po potrebi uredi rok ali ustvari popravljeno predlogo. Izbris same predloge ohrani že zabeležene transakcije. Obnovitev zaključene predloge zahteva ureditev omejitve ali datuma, nato jo lahko nadaljuješ.

Predloge ne izvajajo plačil in ne pošiljajo opomnikov. Pri kreditih se spremljajo vnosi obrokov; preostala glavnica in amortizacijski načrt nista vključena.

### Dokumenti

Ustvari svoje **mape in podmape**, npr. Hiša → Gradbeno dovoljenje ali Garancije → Kuhinja. V vsako mapo lahko shraniš več datotek.

- PDF, JPG, PNG ali WebP, do **20 MB** na datoteko.
- Naziv, opomba in neobvezni datum veljavnosti.
- Neobvezna povezava z določenim finančnim vnosom.
- Iskanje po nazivih, imenih datotek, opombah in mapah.
- Izbrana mapa prikaže tudi vse svoje podmape.
- Prenos je dovoljen samo prijavljenim članom istega gospodinjstva.

Ikona za nalaganje ob finančnem vnosu omogoča hitro pripenjanje računa. Metapodatke in mapo lahko pozneje urediš. Za zamenjavo same datoteke naloži nov dokument in odstrani starega. Prazno mapo izbrišeš z ikono koša v njenem pregledu. Datumi veljavnosti so informativni; dokument se po poteku ne izbriše.

Datoteke niso v javni mapi spletnega strežnika. Preverjen je podpis vrste datoteke, kar ni protivirusni pregled vsebine. Brskalnik jih prenese kot priponke. OCR, samodejno branje računov in vgrajen pregledovalnik PDF niso vključeni.

### Družinski člani in več virov prihodkov

V **Nastavitve → Družinski člani** ali pri družinskem pregledu klikni **Dodaj člana**. Vneseš samo ime oziroma naziv (npr. »Partnerka«) in barvo. E-pošta, povabilo in geslo niso potrebni. Vsi podatki so dostopni prek skupnega prijavnega računa gospodinjstva.

Pri vsakem strošku, prihodku in predlogi je **obvezna izbira člana s seznama**. Poljubnega imena ni mogoče vpisati. Če strošek plačata oba, vnesi vsak plačani del kot svoj vnos z ustreznim članom. Pri strošku član pomeni plačnika; pri prihodku prejemnika. V seznamih prihodkov in stroškov lahko filtriraš posameznega člana, tudi arhiviranega.

Več virov prihodkov dodaš v **Moje postavke → Viri prihodkov**, npr. Služba, S. p., Najemnina. Po želji dodaj podpostavke, npr. Služba → Delodajalec A in Delodajalec B. Pri vnosu prihodka izbereš vir in člana. V statistiki se vsakemu članu prikažejo njegovi viri in skupni prihodki. Viri niso vezani na fiksno mesečno plačo.

Člana lahko preimenuješ, mu spremeniš barvo ali ga arhiviraš. Arhivirani član ohrani zgodovino in statistiko, ni pa na voljo za nove vnose. Najprej je treba urediti ali ustaviti njegove aktivne predloge; vsaj en član mora ostati aktiven. Člana lahko pozneje obnoviš. Vnosi ohranijo istega člana tudi po preimenovanju.

### Družinska statistika

Za izbrani mesec so prikazani:

- **Prihodki člana:** vsota njegovih prejetih prihodkov iz vseh virov.
- **Plačani stroški člana:** vsota vnosov, pri katerih je naveden kot plačnik.
- **Odstotek prihodka za stroške:** njegovi stroški / njegovi prihodki × 100. Če prihodka ni, je prikazan pomišljaj z razlago; rezultat ni izmišljenih 0 %.
- **Prihodkovni delež:** delež člana v skupnih prihodkih gospodinjstva.
- **Delež stroškov:** delež člana v vseh vnesenih plačanih stroških.
- **Sorazmerni prispevek:** skupni stroški × prihodkovni delež člana. Pozitivna razlika od tega zneska pomeni, da je član plačal več od sorazmernega izračuna. Zaokroževanje je v centih in ohrani skupni znesek.

Grafi primerjajo deleže ter delež lastnega prihodka za stroške. Uporabljajo vse vnesene plačane stroške gospodinjstva; predvideni vnosi niso vključeni. Izračun je primerjava vnesenih podatkov in ne izvaja poravnav ali nakazil.

### Profil in varnost

V profilu spremeniš ime in geslo, pregledaš seje ter odjaviš druge naprave. Po spremembi gesla se druge seje prekinejo. Na prijavi je ponastavitev gesla po e-pošti. MFA po e-pošti je obvezen in ga spletni vmesnik ne omogoča izključiti.

Če izgubiš dostop do produkcijskega e-poštnega predala, lahko kot skrbnik računalnika iz produkcijske mape izvedeš:

```powershell
docker compose -p domora -f compose.yaml exec app node scripts/recover-owner.mjs stari-naslov@primer.si novi-naslov@primer.si --confirm
```

Ukaz spremeni naslov izbranega lastnika in razveljavi njegove seje ter čakajoče prijavne kode. MFA ostane obvezen. Nato se prijavi ali zahtevaj ponastavitev gesla na nov naslov. To je lokalno skrbniško orodje, ne spletna možnost za obhod prijave. Spletne spremembe prijavnega e-poštnega naslova in obnovitvene kode v tej različici niso vključene.

## Produkcijske kopije in obnova

Kopije nastajajo samo v produkciji ob zagonu storitve in nato vsakih 24 ur njenega delovanja. Ostane 30 uspešnih kopij v mapi `Domora/backups`. Pri ugasnjenem laptopu oziroma ustavljenem Dockerju ne tečejo. Za zaščito pred okvaro diska kopiraj arhiv še na drug varen nosilec. Arhivi vsebujejo zasebne podatke in niso posebej šifrirani.

Ročno: `node scripts/backup.mjs` iz produkcijske mape na veji `prod`. Obnova: `node scripts/restore.mjs backups/DEJANSKO-IME.tar.gz --confirm`. Pred obnovitvijo se izdela kopija trenutne produkcije. Razvoj se ne spreminja.

Začetno čiščenje, ki si ga zahteval, izvede samo `node scripts/runtime.mjs prod reset --confirm`. Po njem so odstranjeni tudi prijavni računi in priponke; registracija je znova prazna. Migracije in kopije ostanejo. Običajne nadgradnje uporabljajo `prod deploy` in podatkov ne praznijo.

## Preverjanje in omejitve

Avtomatski testi preverjajo finance, migracije, običajno registracijo, MFA, ločitev gospodinjstev, obe imeni sejnih piškotkov, Git worktree, ločene skrivnosti, varovala čiščenja in sam SQL za izbris. GitHub Actions vsebuje tudi Docker zagon obeh okolij. V pripravljalnem okolju ni Docker daemona; lokalni Windows zagon, dejanska obnova in GitHub povezava se preverijo pri tebi.

Za javno gostovanje uredi domeno, HTTPS in reverse proxy, varne skrivnosti, nadzor nad registracijo in zunanje kopije. Razvojne aplikacije ter Mailpit ne objavljaj na internetu. Privzete objave portov so omejene na localhost.
