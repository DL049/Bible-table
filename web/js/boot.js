"use strict";
// start the app once every feature file has registered itself
loadBible();
connect();
setTimeout(maybeWelcome, 1200);
initExtras();
