/**
 * The tasks everyone gets. Correct texts and months freely, but **never change or reuse an id**:
 * it is what homes have stored in their history.
 */
import type { HomeType } from '@home-keeper/shared';

export interface BuiltInTask {
  id: string;
  homes: readonly HomeType[];
  months: readonly number[];
  /** Title and description. */
  da: readonly [string, string];
  en: readonly [string, string];
}

const HOUSE = ['house'] as const;
const APARTMENT = ['apartment'] as const;
const BOTH = ['house', 'apartment'] as const;

export const BUILT_IN_TASKS: readonly BuiltInTask[] = [
  {
    id: 'test-smoke-alarms', homes: BOTH, months: [6, 12],
    da: ['Test røgalarmerne', 'Tryk på testknappen på hver alarm. Skift batteriet, hvis lyden er svag, og hele alarmen, når den er 10 år gammel.'],
    en: ['Test the smoke alarms', 'Press the test button on each alarm. Change the battery if the sound is weak, and the whole alarm when it is 10 years old.'],
  },
  {
    id: 'test-rcd', homes: BOTH, months: [3, 10],
    da: ['Test HPFI-afbryderen', 'Tryk på testknappen i eltavlen. Strømmen skal afbrydes med det samme. Gør den ikke det, så kontakt en elektriker.'],
    en: ['Test the residual current device', "Press the test button in the fuse box. The power must go off at once. If it doesn't, contact an electrician."],
  },
  {
    id: 'bleed-radiators', homes: BOTH, months: [10],
    da: ['Udluft radiatorerne', 'Luk luft ud af radiatorer, der klukker eller kun er varme forneden. I en lejlighed kan det være viceværtens opgave.'],
    en: ['Bleed the radiators', "Let air out of radiators that gurgle or are only warm at the bottom. In an apartment, this may be the caretaker's job."],
  },
  {
    id: 'check-heating-pressure', homes: HOUSE, months: [10],
    da: ['Tjek trykket på varmeanlægget', 'Aflæs trykket, og fyld vand på, hvis det er lavere end anbefalet i anlæggets vejledning. Gør det efter udluftning af radiatorerne.'],
    en: ["Check the heating system's pressure", "Read the pressure, and add water if it is lower than the system's manual recommends. Do it after bleeding the radiators."],
  },
  {
    id: 'service-heating', homes: HOUSE, months: [9],
    da: ['Bestil eftersyn af varmeanlægget', 'Få varmepumpen, fyret eller fjernvarmeanlægget set efter, før det bliver koldt. Vejledningen fortæller, hvor tit det er nødvendigt.'],
    en: ['Book a heating service', 'Have the heat pump, boiler or district heating unit checked before it gets cold. The manual says how often it is needed.'],
  },
  {
    id: 'exercise-stopcocks', homes: BOTH, months: [6],
    da: ['Motionér stophanerne', 'Luk og åbn hanerne til vandet, så de ikke sætter sig fast. Sørg for, at alle ved, hvor hovedhanen er.'],
    en: ['Exercise the stopcocks', "Close and open the water valves so they don't get stuck. Make sure everyone knows where the main one is."],
  },
  {
    id: 'clean-gutters', homes: HOUSE, months: [4, 11],
    da: ['Rens tagrenderne', 'Fjern blade og mos, og skyl efter, så du kan se, at vandet løber væk gennem nedløbsrørene.'],
    en: ['Clean the gutters', 'Remove leaves and moss, and flush with water to see that it runs away through the downpipes.'],
  },
  {
    id: 'clean-outdoor-drains', homes: HOUSE, months: [5, 11],
    da: ['Rens udendørs afløb og brønde', 'Tøm sandfang og riste ved nedløb, kældertrappe og indkørsel, så de kan klare et skybrud.'],
    en: ['Clean the outdoor drains', 'Empty sand traps and grates by downpipes, basement stairs and driveway, so they can handle a cloudburst.'],
  },
  {
    id: 'check-roof', homes: HOUSE, months: [4],
    da: ['Se taget efter', 'Kig efter løse eller knækkede tagsten og utætte inddækninger efter vinteren. Brug en kikkert fra jorden.'],
    en: ['Look over the roof', 'Look for loose or broken tiles and leaking flashings after the winter. Use binoculars from the ground.'],
  },
  {
    id: 'check-foundation', homes: HOUSE, months: [6],
    da: ['Tjek sokkel og facade', 'Kig efter nye revner, løse fuger og afskallet puds. Tag et billede af revner, så du kan se, om de vokser.'],
    en: ['Check the foundation and walls', 'Look for new cracks, loose joints and flaking plaster. Take a photo of cracks, so you can see if they grow.'],
  },
  {
    id: 'check-damp', homes: HOUSE, months: [2],
    da: ['Tjek for fugt', 'Se efter mørke pletter, skimmel og muggen lugt på loftet, i kælderen og i krybekælderen.'],
    en: ['Check for damp', 'Look for dark spots, mould and a musty smell in the attic, basement and crawl space.'],
  },
  {
    id: 'check-exterior-wood', homes: HOUSE, months: [5],
    da: ['Se vinduer og træværk efter udenpå', 'Kig efter afskallet maling og blødt træ på vinduer, døre og udhæng. Mal eller reparer i tørt vejr.'],
    en: ['Look over windows and exterior wood', 'Look for flaking paint and soft wood on windows, doors and eaves. Paint or repair in dry weather.'],
  },
  {
    id: 'check-window-seals', homes: BOTH, months: [9],
    da: ['Tjek tætningslister', 'Mærk efter træk ved vinduer og døre, og skift lister, der er hårde eller revnede.'],
    en: ['Check the draught seals', 'Feel for draughts at windows and doors, and replace seals that are hard or cracked.'],
  },
  {
    id: 'open-outdoor-tap', homes: HOUSE, months: [4],
    da: ['Åbn for udendørs vand', 'Luk op for hanen, når nattefrosten er ovre, og tjek, at den ikke drypper.'],
    en: ['Turn on the outdoor water', "Open the tap when the night frosts are over, and check that it doesn't drip."],
  },
  {
    id: 'close-outdoor-tap', homes: HOUSE, months: [10],
    da: ['Luk for udendørs vand', 'Luk for vandet indefra, og tøm hane og haveslange før første frost.'],
    en: ['Turn off the outdoor water', 'Turn the water off from the inside, and empty the tap and garden hose before the first frost.'],
  },
  {
    id: 'treat-terrace', homes: HOUSE, months: [5],
    da: ['Rens og behandl terrassen', 'Fjern alger, lad træet tørre, og giv det olie eller træbeskyttelse.'],
    en: ['Clean and treat the terrace', 'Remove algae, let the wood dry, and give it oil or wood preservative.'],
  },
  {
    id: 'trim-hedge', homes: HOUSE, months: [6, 9],
    da: ['Klip hækken', 'Tjek for fuglereder, før du går i gang. Hækken må ikke genere på fortov og vej.'],
    en: ['Trim the hedge', 'Check for bird nests before you start. The hedge must not be in the way on pavement and road.'],
  },
  {
    id: 'service-lawnmower', homes: HOUSE, months: [3],
    da: ['Gør plæneklipperen klar', 'Rens den, slib kniven, og skift olie på en benzinklipper. Tag batteriet eller tændrøret af først.'],
    en: ['Get the lawnmower ready', 'Clean it, sharpen the blade, and change the oil on a petrol mower. Remove the battery or spark plug first.'],
  },
  {
    id: 'clean-balcony-drain', homes: APARTMENT, months: [4, 10],
    da: ['Rens altanens afløb', 'Fjern blade og skidt, så regnvandet kan løbe væk.'],
    en: ['Clean the balcony drain', 'Remove leaves and dirt so rainwater can run away.'],
  },
  {
    id: 'clean-cooker-hood', homes: BOTH, months: [2, 8],
    da: ['Rens emhættens filter', 'Vask metalfiltret i opvaskemaskinen eller i varmt sæbevand. Et kulfilter skal skiftes i stedet.'],
    en: ['Clean the cooker hood filter', 'Wash the metal filter in the dishwasher or in hot soapy water. A charcoal filter must be replaced instead.'],
  },
  {
    id: 'clean-vents', homes: BOTH, months: [3, 9],
    da: ['Rens ventilerne', 'Støv ventiler af i bad, køkken og vinduer, og lad dem stå åbne. Skift filtre, hvis du har et ventilationsanlæg.'],
    en: ['Clean the air vents', 'Dust the vents in bathroom, kitchen and windows, and leave them open. Change the filters if you have a ventilation system.'],
  },
  {
    id: 'clean-drains', homes: BOTH, months: [2, 8],
    da: ['Rens afløb og vandlåse', 'Fjern hår og sæberester i gulvafløb og håndvask, og skyl efter med varmt vand.'],
    en: ['Clean drains and traps', 'Remove hair and soap from the floor drain and sink, and flush with hot water.'],
  },
  {
    id: 'descale-taps', homes: BOTH, months: [1, 7],
    da: ['Afkalk haner og bruser', 'Læg perlator og brusehoved i eddike, og skyl dem grundigt.'],
    en: ['Descale taps and shower', 'Soak the aerators and shower head in vinegar, and rinse them well.'],
  },
  {
    id: 'clean-dishwasher', homes: BOTH, months: [4, 10],
    da: ['Rens opvaskemaskinen', 'Skyl filter og spulearme, og tør tætningslisten af. Kør et tomt program ved høj temperatur.'],
    en: ['Clean the dishwasher', 'Rinse the filter and spray arms, and wipe the seal. Run an empty programme at a high temperature.'],
  },
  {
    id: 'clean-washing-machine', homes: BOTH, months: [3, 9],
    da: ['Rens vaskemaskinen', 'Tøm filtret, rens sæbeskuffen, og kør et tomt program ved mindst 60 grader.'],
    en: ['Clean the washing machine', 'Empty the filter, clean the soap drawer, and run an empty programme at 60 degrees or more.'],
  },
  {
    id: 'defrost-freezer', homes: BOTH, months: [1],
    da: ['Afrim fryseren', 'Sluk den, lad isen smelte, og tør den af. Et tykt lag is øger strømforbruget.'],
    en: ['Defrost the freezer', 'Turn it off, let the ice melt, and wipe it dry. A thick layer of ice uses more power.'],
  },
];
