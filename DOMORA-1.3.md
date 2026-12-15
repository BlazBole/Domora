# Domora 1.3.0

## Namestitev v razvoj

Paket je namenjen obstoječi Domori 1.2 z zadnjima popravkoma za dnevne kopije in veji main ter develop. Pripravljen je iz teh treh arhivov. Vsebine tvoje trenutne veje na GitHubu nisem mogel primerjati. Datoteke v ZIP-u se ob kopiranju prepišejo v celoti. Če si jih vmes spreminjal, jih prej shrani v Git in preglej razlike, da ohraniš svoje spremembe.

1. V PowerShellu odpri razvojno mapo in preveri vejo.

~~~powershell
Set-Location 'C:\Users\blazb\Documents\LocalProjects\Domora\Domora'
git status --short --branch
~~~

2. Na veji develop s čistim delovnim drevesom ustavi samo razvojno Domoro.

~~~powershell
node scripts/runtime.mjs razvoj stop
~~~

3. Vsebino ZIP-a prekopiraj neposredno v to mapo ob package.json. Združi mape in prepiši priložene datoteke. Preveri tudi .github/workflows/ci.yml, src/app/studio.css in public/fonts. Če si ZIP shranil v običajno mapo Prenosi, lahko namesto ročnega kopiranja uporabiš spodnji ukaz.

~~~powershell
Expand-Archive -LiteralPath "$HOME\Downloads\Domora-1.3.0-drop-in.zip" -DestinationPath . -Force
~~~

4. Preveri razlike in zaženi preverjanje. Pred vsakim naslednjim korakom počakaj, da se prejšnji uspešno konča.

~~~powershell
git status --short
git diff --stat
node scripts/runtime.mjs razvoj check
node scripts/runtime.mjs razvoj start
~~~

Za to različico ni nove migracije. Paket ne vsebuje .env, oznake instance, podatkov, varnostnih kopij, produkcijskega compose.yaml ali sprememb skript za združevanje vej. Razvojni compose.razvoj.yaml uporablja Mailpit na naslovu 127.0.0.1 in vrednost MAILPIT_PORT iz tvoje .env. Privzeti vhod je 4389. Razvojni projekt ostane domora-razvoj. Ne zaganjaj ponovne priprave repozitorija ali ponastavitve baze.

## Hiter preizkus

- Odpri [razvojno aplikacijo](http://localhost:4388/) in [testno pošto](http://localhost:4389/). Če si vrata prilagodil, upoštevaj izpis ukaza za zagon. Prijavi se s kodo iz razvojne pošte in preveri odjavo.
- Na pregledu preklopi na 12 mesecev in izberi stolpec prejšnjega meseca. Ob dodajanju stroška preveri predlagani datum. Pri tekočem mesecu se predlaga današnji datum, pri drugih prvi dan izbranega meseca.
- Mesečni preostanek je razlika med prejetimi prihodki in plačanimi stroški. Napoved dodatno odšteje še neplačane stroške, vnesene v izbrani mesec. Samostojnih predlog ponavljajočih se obveznosti ne odšteje. Ikona očesa skrije zneske na pregledu do ponovnega vklopa oziroma osvežitve strani. Druge strani in izvozi še vedno prikazujejo zneske.
- S Ctrl + K ali Cmd + K poišči dokument ali vnos iz drugega meseca. Iskanje deluje tudi brez šumnikov. Enter odpre prvi zadetek, Esc zapre iskanje.
- V Dokumente spusti eno datoteko PDF, JPG, PNG ali WebP do 20 MB. Preveri naziv, mapo, rok in povezavo z vnosom, nato jo shrani. Povleci kartico na drugo mapo ali na telefonu uporabi Uredi. Preizkusi prenos in filter veljavnosti.
- Preveri, da po spremembi gesla preostale seje izgubijo dostop. Aplikacija dodatno preverja izvor zahtev, vsebino in imena priponk ter omejuje izvoze CSV. Preverjanje glave in konca datoteke ne nadomešča protivirusnega pregleda.

## Objava

Po pregledu sprememb dodaj samo datoteke posodobitve. Spodnji ukaz predpostavlja, da pred namestitvijo ni bilo drugih sprememb v teh mapah.

~~~powershell
git add -- .github/workflows/ci.yml scripts/ci-smoke.mjs compose.razvoj.yaml package.json package-lock.json next.config.ts public/fonts src tests/domain.test.ts tests/integration.mjs DOMORA-1.3.md
git diff --cached --stat
git commit -m "Refresh Domora dashboard, harden uploads and fix Docker smoke tests"
git push origin develop
~~~

V GitHub Actions počakaj na uspeh vseh treh opravil v Domora checks. Če katero pade, v njem poišči prvo konkretno napako s pripadajočim imenom storitve. Pred posredovanjem dnevnika odstrani gesla, žetone in povezave do baze.

Ko je develop preizkušen in obe delovni drevesi čisti, v Domora-live na veji main uporabi obstoječo skripto za prenos sprememb. Ta ponovno preveri razvoj, združi veji ter začne produkcijsko posodobitev z varnostno kopijo. Če je že združila veji in se nato ustavi, pred nadaljevanjem preveri stanje namestitve in dnevnik kopije.

~~~powershell
Set-Location ..\Domora-live
git status --short --branch
node scripts/promote.mjs
~~~

Po uspešni posodobitvi preveri lokalno produkcijo in šele nato objavi main.

~~~powershell
git push origin main
~~~

## Kaj je preverjeno

V čisti kopiji projekta so uspeli npm ci, preverjanje tipov, 17 testov, integracijska preizkusa v obeh načinih s testno bazo in pošto ter produkcijska gradnja. npm audit ob preizkusu ni prijavil znanih ranljivosti. V Chromiumu sem preizkusil nadzorno ploščo z vzorčnimi podatki in simuliranimi odgovori API.

Posnetek GitHuba prikazuje padec docker-smoke (prod) in preklic razvojnega preizkusa. Iz posnetka ni razvidna konkretna napaka. Popravek pripravi pravice za zunanjo mapo ../backups/domora-live na začasnem izvajalniku GitHub Actions. Preizkus preveri obstoj arhiva, izpis njegove vsebine ter prisotnost datotek database.dump in manifest.json ter mape uploads. Preizkusa tečeta neodvisno. V tem okolju ni bilo Dockerja in dostopa do dnevnika konkretnega zagona na GitHubu. Preizkus arhiva ne izvaja obnove podatkov.
