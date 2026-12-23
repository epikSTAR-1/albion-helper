// Numbers taken from the game files (ao-data/ao-bin-dumps) that recipes.js does not carry.

// seconds to craft one piece = CRAFT_SEC[tier + enchantment] x CRAFT_SLOT[slot]
const CRAFT_SEC = {"4":0.333,"5":0.5,"6":0.667,"7":0.833,"8":1.25,"9":1.5,"10":1.8,"11":2.16,"12":2.52};
const CRAFT_SLOT = {"HEAD":1,"SHOES":1,"OFF":1,"CAPE":1,"CAPEITEM":1,"ARMOR":2,"BAG":2,"MAIN":3,"2H":4};

// quality points a salad adds while its effect lasts; upgrades .1-.3 add one step each
const SALAD_SEC = 120;
const SALADS = [['T2_MEAL_SALAD', 33], ['T2_MEAL_SALAD@1', 49.5], ['T2_MEAL_SALAD@2', 66], ['T2_MEAL_SALAD@3', 82.5],
  ['T4_MEAL_SALAD', 66], ['T4_MEAL_SALAD@1', 82.5], ['T4_MEAL_SALAD@2', 99], ['T4_MEAL_SALAD@3', 115.5],
  ['T6_MEAL_SALAD', 99], ['T6_MEAL_SALAD@1', 115.5], ['T6_MEAL_SALAD@2', 132], ['T6_MEAL_SALAD@3', 148.5]];

// stones per upgrade step (.0 to .1 runes, .1 to .2 souls, .2 to .3 relics)
const ENCHANT_STONES = ['RUNE', 'SOUL', 'RELIC'];
const ENCHANT_COUNT = { HEAD: 96, SHOES: 96, OFF: 96, CAPE: 96, CAPEITEM: 96, ARMOR: 192, BAG: 192, MAIN: 288, '2H': 384 };

// resource return = b / (1 + b), b = city + refining bonus of the city + focus
const REFINE_CITY = { ORE: 'Thetford', FIBER: 'Lymhurst', ROCK: 'Bridgewatch', HIDE: 'Martlock', WOOD: 'Fort Sterling' };
const REFINE_BASE = 0.18, REFINE_BONUS = 0.40, REFINE_FOCUS = 0.59;

// crops: seed -> [harvest, price at the farming merchant, chance to get the seed back, extra chance when watered, cities with +10 %]
const PLANTS = {
  T1_FARM_CARROT_SEED: ["T1_CARROT",2000,0,2,["Lymhurst","Brecilien"]],
  T2_FARM_BEAN_SEED: ["T2_BEAN",3000,0.3333,1.3333,["Bridgewatch","Brecilien"]],
  T3_FARM_WHEAT_SEED: ["T3_WHEAT",5000,0.6,0.8,["Martlock","Brecilien"]],
  T4_FARM_TURNIP_SEED: ["T4_TURNIP",7500,0.7333,0.5333,["Fort Sterling","Brecilien"]],
  T5_FARM_CABBAGE_SEED: ["T5_CABBAGE",10000,0.8,0.4,["Thetford","Brecilien"]],
  T6_FARM_POTATO_SEED: ["T6_POTATO",15000,0.8667,0.2667,["Martlock","Brecilien"]],
  T7_FARM_CORN_SEED: ["T7_CORN",22500,0.9111,0.1778,["Bridgewatch","Brecilien"]],
  T8_FARM_PUMPKIN_SEED: ["T8_PUMPKIN",30000,0.9333,0.1333,["Lymhurst","Brecilien"]],
  T2_FARM_AGARIC_SEED: ["T2_AGARIC",3000,0.3333,1.3333,["Thetford"]],
  T3_FARM_COMFREY_SEED: ["T3_COMFREY",5000,0.6,0.8,["Caerleon"]],
  T4_FARM_BURDOCK_SEED: ["T4_BURDOCK",7500,0.7333,0.5333,["Lymhurst"]],
  T5_FARM_TEASEL_SEED: ["T5_TEASEL",10000,0.8,0.4,["Bridgewatch","Caerleon"]],
  T6_FARM_FOXGLOVE_SEED: ["T6_FOXGLOVE",15000,0.8667,0.2667,["Martlock"]],
  T7_FARM_MULLEIN_SEED: ["T7_MULLEIN",22500,0.9111,0.1778,["Thetford","Caerleon"]],
  T8_FARM_YARROW_SEED: ["T8_YARROW",30000,0.9333,0.1333,["Fort Sterling"]]
};
const PLANT_YIELD = 4.5, PLANT_FOOD = 48, MEAT_FOOD = 52; // average harvest of one plant; nutrition of one crop / one piece of meat

// animals: baby -> [price at the merchant, hours to grow, chance of offspring, extra chance when nurtured, food to grow, kind of food,
//   favourite food (counts double), [product, amount, hours, food per cycle], meat from one, cities with +10 % products]
const ANIMALS = {
  T3_FARM_OX_BABY: [25000,44,0.84,0.2,480,"plants","",null,0,[]],
  T4_FARM_OX_BABY: [75000,92,0.7867,0.1333,1440,"plants","",null,0,[]],
  T5_FARM_OX_BABY: [225000,140,0.7867,0.0889,4320,"plants","",null,0,[]],
  T6_FARM_OX_BABY: [675000,188,0.8104,0.0593,12961,"plants","",null,0,[]],
  T7_FARM_OX_BABY: [2025000,236,0.842,0.0395,38883,"plants","",null,0,[]],
  T8_FARM_OX_BABY: [6075000,284,0.8736,0.0263,116579,"plants","",null,0,[]],
  T3_FARM_HORSE_BABY: [25000,44,0.84,0.2,480,"plants","",null,0,[]],
  T4_FARM_HORSE_BABY: [75000,92,0.7867,0.1333,1440,"plants","",null,0,[]],
  T5_FARM_HORSE_BABY: [225000,140,0.7867,0.0889,4320,"plants","",null,0,[]],
  T6_FARM_HORSE_BABY: [675000,188,0.8104,0.0593,12961,"plants","",null,0,[]],
  T7_FARM_HORSE_BABY: [2025000,236,0.842,0.0395,38883,"plants","",null,0,[]],
  T8_FARM_HORSE_BABY: [6075000,284,0.8736,0.0263,116579,"plants","",null,0,[]],
  T6_FARM_DIREWOLF_BABY: [0,188,0,0.06,12961,"meat","",null,0,[]],
  T7_FARM_DIREBOAR_BABY: [0,236,0,0.04,38883,"meat","",null,0,[]],
  T8_FARM_DIREBEAR_BABY: [0,284,0,0.025,116579,"meat","",null,0,[]],
  T7_FARM_SWAMPDRAGON_BABY: [0,236,0,0.04,38883,"meat","",null,0,[]],
  T8_FARM_MAMMOTH_BABY: [0,284,0,0.025,116579,"plants","",null,0,[]],
  T5_FARM_COUGAR_BABY: [0,140,0,0.1,4320,"meat","",null,0,[]],
  T8_FARM_DIREWOLF_BABY: [0,284,0,0.025,116579,"meat","",null,0,[]],
  T4_FARM_GIANTSTAG_BABY: [0,92,0,0.175,1440,"plants","",null,0,[]],
  T6_FARM_GIANTSTAG_BABY: [0,188,0,0.06,12961,"plants","",null,0,[]],
  T6_FARM_GIANTSTAG_MOOSE_BABY: [0,188,0,0.06,12961,"plants","",null,0,[]],
  T5_FARM_MOABIRD_FW_BRIDGEWATCH_BABY: [0,140,0,0.1,4320,"plants","",null,0,[]],
  T5_FARM_DIREBEAR_FW_FORTSTERLING_BABY: [0,140,0,0.1,4320,"meat","",null,0,[]],
  T5_FARM_DIREBOAR_FW_LYMHURST_BABY: [0,140,0,0.1,4320,"meat","",null,0,[]],
  T5_FARM_RAM_FW_MARTLOCK_BABY: [0,140,0,0.1,4320,"plants","",null,0,[]],
  T5_FARM_SWAMPDRAGON_FW_THETFORD_BABY: [0,140,0,0.1,4320,"meat","",null,0,[]],
  T5_FARM_GREYWOLF_FW_CAERLEON_BABY: [0,140,0,0.1,4320,"meat","",null,0,[]],
  T5_FARM_OWL_FW_BRECILIEN_BABY: [0,140,0,0.1,4320,"meat","",null,0,[]],
  T5_FARM_SPIDER_HELL_BABY: [0,140,0,0.1,4320,"meat","",null,0,[]],
  T8_FARM_MOABIRD_FW_BRIDGEWATCH_BABY: [0,284,0,0.025,116579,"plants","",null,0,[]],
  T8_FARM_DIREBEAR_FW_FORTSTERLING_BABY: [0,284,0,0.025,116579,"meat","",null,0,[]],
  T8_FARM_DIREBOAR_FW_LYMHURST_BABY: [0,284,0,0.025,116579,"meat","",null,0,[]],
  T8_FARM_RAM_FW_MARTLOCK_BABY: [0,284,0,0.025,116579,"plants","",null,0,[]],
  T8_FARM_SWAMPDRAGON_FW_THETFORD_BABY: [0,284,0,0.025,116579,"meat","",null,0,[]],
  T8_FARM_GREYWOLF_FW_CAERLEON_BABY: [0,284,0,0.025,116579,"meat","",null,0,[]],
  T8_FARM_OWL_FW_BRECILIEN_BABY: [0,284,0,0.025,116579,"meat","",null,0,[]],
  T8_FARM_SPIDER_HELL_BABY: [0,284,0,0.025,116579,"meat","",null,0,[]],
  T3_FARM_CHICKEN_BABY: [5000,44,0.6,0.8,864,"plants","T3_WHEAT",["T3_EGG",9,22,863.9685829606196],18,["Fort Sterling"]],
  T4_FARM_GOAT_BABY: [7500,44,0.7333,0.5333,864,"plants","T4_TURNIP",["T4_MILK",9,22,863.9685829606196],18,["Bridgewatch"]],
  T5_FARM_GOOSE_BABY: [10000,44,0.8,0.4,864,"plants","T5_CABBAGE",["T5_EGG",9,22,863.9685829606196],18,["Lymhurst"]],
  T6_FARM_SHEEP_BABY: [15000,44,0.8667,0.2667,864,"plants","T6_POTATO",["T6_MILK",9,22,863.9685829606196],18,["Fort Sterling"]],
  T7_FARM_PIG_BABY: [22500,44,0.9111,0.1778,864,"plants","T7_CORN",null,18,[]],
  T8_FARM_COW_BABY: [30000,44,0.9333,0.1333,864,"plants","T8_PUMPKIN",["T8_MILK",9,22,863.9685829606196],18,["Martlock"]]
};
