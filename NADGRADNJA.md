# Nadgradnja na Domora 1.2

Glavno navodilo je **OKOLJI-IN-GIT.md**. Ohrani produkcijsko `.env`, mapo `backups` in Docker volumne. Kopiraj novo kodo v obstoječo Domoro, nato pripravi Git delovni drevesi.

Če želiš ohraniti podatke in samo nadgraditi, uporabi `node scripts/runtime.mjs prod deploy` po pripravi okolij.

Ker si za novo produkcijsko uporabo zahteval prazno bazo, je priložen ločen ukaz `node scripts/runtime.mjs prod reset --confirm`. Ta po uspešni varnostni kopiji izbriše račune, finančne podatke in priponke ter produkcijo znova zažene prazno. Razvoja in kopij ne izbriše.

Za novo pravo uporabo se nato registriraj v produkciji. Za testne podatke uporabi ločen razvoj. Običajne prihodnje nadgradnje ne uporabljajo ukaza reset.
