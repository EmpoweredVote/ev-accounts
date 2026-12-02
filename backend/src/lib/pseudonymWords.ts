/**
 * Word lists for generated public names (sign-up redesign D11): three words, e.g. SwiftCedarOtter.
 *
 * CURATION RULES (2026-09-13 curation still holds; the seed words from displayName.ts are all kept):
 *  - nothing that reads as an insult alone or in any pairing: no body, sex, violence, disability, age, gender,
 *    ethnicity, nationality, religion or politics words;
 *  - no colour that doubles as a race label (no Black/White/Yellow/Red/Brown); Crimson, Scarlet, Ruby are fine;
 *  - no animal that is also an insult (pig, rat, snake, worm, donkey, chicken, sheep, monkey, weasel, vulture,
 *    hyena, jackal, cow, goat, dog, ape, vermin);
 *  - nothing that could be a staff or EV lookalike.
 * pseudonymRules.test.ts proves every word and a large random sample of combinations pass the blocklist.
 * The size of the pool is MEASURED in that test file, not claimed here.
 */

function words(s: string): string[] {
  return Array.from(new Set(s.split(/\s+/).filter(Boolean)));
}

/** Slot 1 — qualities. */
export const QUALITIES = words(`
Able Abundant Adept Adroit Affable Agile Airy Alert Alive Amiable Ample Ardent Artful Assured Astute Attentive
Avid Balanced Beaming Bold Bonny Boundless Bountiful Brainy Brave Breezy Bright Brisk Bubbly Buoyant Busy Calm
Candid Capable Careful Charming Cheerful Cheery Chipper Chosen Civic Classic Clear Clever Cogent Competent Composed
Confident Constant Cool Cordial Cosmic Courteous Cozy Creative Crisp Curious Dapper Daring Dauntless Dazzling Dear
Decent Dedicated Deft Dependable Determined Devoted Diligent Direct Discreet Distinct Dreamy Driven Durable Dynamic
Eager Earnest Easy Effective Elegant Eloquent Endless Energetic Engaged Epic Equal Ethical Even Exact Excellent
Expert Fabled Fabulous Fair Faithful Famed Fancy Fearless Fervent Festive Fiery Fine Firm Fleet Fluent Focused Fond
Fortunate Forward Frank Free Fresh Friendly Frosty Fun Gallant Genial Gentle Genuine Giddy Gifted Glad Gleaming
Glorious Glowing Graceful Grand Grateful Great Grounded Guiding Hale Handy Happy Hardy Harmonic Hearty Helpful Heroic
Honest Hopeful Humble Hushed Ideal Illustrious Ingenious Inspired Intrepid Inventive Jaunty Jazzy Jolly Jovial Joyful
Jubilant Just Keen Kind Lasting Lavish Leal Level Light Lively Lofty Loyal Lucid Lucky Lush Magic Majestic Mellow
Merry Mindful Modest Moral Mutual Natural Neat Nimble Noble Notable Open Optimal Orderly Patient Peaceful Perky
Playful Plucky Polished Polite Positive Precise Prime Prompt Proud Prudent Pure Quaint Quick Quiet Radiant Rapid
Ready Real Regal Resolute Robust Rosy Round Royal Rustic Sage Serene Sharp Shiny Sincere Skilled Sleek Smart Smooth
Snappy Snug Solid Sound Speedy Spirited Splendid Spry Stable Steady Stellar Sterling Still Stout Sturdy Suave Sunny
Super Sure Sweet Swift Tactful Tender Thankful Thorough Thriving Tidy Timely Tranquil True Trusty Upbeat Upright
Valiant Vast Verdant Vibrant Vigilant Vital Vivid Warm Watchful Wholesome Willing Winning Wise Witty Worthy Zany
Zesty Zippy Amber Autumn Cedar Cobalt Coral Crimson Dawn Ember Golden Hazel Indigo Ivory Jade Lunar Olive Onyx
Placid Ruby Scarlet Silver Solar Teal Tidal
`);

/** Slot 2 — materials, colours and places in nature. */
export const NATURE = words(`
Acorn Alder Almond Amber Apricot Arctic Ash Aspen Autumn Azure Bamboo Banyan Barley Basalt Basil Bay Bayou Beacon
Berry Birch Blizzard Blossom Bluff Boulder Bramble Brass Breeze Briar Brine Bronze Brook Burrow Butter Cactus Cairn
Camellia Canopy Canyon Cascade Cavern Cedar Chalk Cherry Chestnut Chime Cider Cinder Cirrus Citrus Clay Clover Cloud
Cobalt Cocoa Comet Compass Copper Coral Cotton Cove Crest Crimson Crocus Crystal Current Cypress Dahlia Daisy Dapple
Dawn Dell Delta Desert Dew Dingle Drift Drizzle Dune Dusk Ebb Ebony Eclipse Elm Ember Emerald Estuary Evergreen Falls
Fennel Fern Fig Fir Fjord Flax Fleece Flint Flurry Fog Foothill Forest Fossil Fountain Frost Gale Garnet Gem Geyser
Ginger Glacier Glade Glen Glimmer Gorge Granite Gravel Grove Gulf Gust Harbor Harvest Haven Haze Hazel Heather
Hickory Highland Hill Hollow Honey Horizon Hyacinth Indigo Inlet Iris Iron Island Ivory Ivy Jade Jasper Jewel Jungle
Juniper Kelp Knoll Lace Lagoon Lake Lantern Larch Lava Lavender Ledge Lemon Lichen Lilac Lily Lime Linen Loam Lodge
Lotus Lunar Magnolia Mango Maple Marble Marsh Meadow Mesa Midnight Mint Mirror Mist Monsoon Moon Moor Moss Mountain
Mulberry Myrtle Nebula Nectar Nettle Noon North Nutmeg Oak Oasis Oat Ocean Olive Onyx Opal Orbit Orchard Orchid
Pasture Peach Peak Pearl Pebble Peony Pepper Petal Pier Pine Plateau Plum Pond Pool Poplar Poppy Prairie Prism
Pumpkin Quarry Quartz Quill Radish Rain Rapids Reef Ridge Rill Rime Ripple River Rivulet Rock Rose Rowan Saddle
Saffron Sage Salt Sand Sandbar Sapphire Savanna Scarlet Sea Seed Shade Shale Shore Sierra Silver Sky Slate Sleet Snow
Sol Solar Sorrel Spark Spring Sprout Spruce Star Stone Storm Stream Sugar Summit Sun Sunrise Sunset Tangerine Teal
Terrace Thicket Thistle Thunder Thyme Tide Timber Topaz Trail Trellis Tropic Tulip Tundra Twig Twilight Umber Vale
Valley Vapor Velvet Vine Violet Walnut Wave Wheat Whisper Wildwood Willow Wind Winter Wisteria Woodland Yarrow
Zenith Zephyr
`);

/** Slot 3 — animals. The 42 from the 2026-09-13 curation come first. */
export const ANIMALS = words(`
Otter Wolverine Falcon Heron Bison Marten Osprey Lynx Puffin Badger Beaver Sparrow Finch Marmot Ibis Crane Egret
Salmon Sable Stoat Tapir Vole Wren Gecko Newt Quail Raven Robin Skink Turtle Vireo Walrus Whale Bittern Dunlin
Godwit Kestrel Merlin Plover Hare Moose Pika
Albatross Alpaca Antelope Armadillo Auk Avocet Axolotl Beetle Blackbird Bluebird Bobcat Bunting Butterfly Camel
Canary Capybara Cardinal Caribou Catbird Chickadee Chipmunk Cicada Condor Cormorant Cougar Coyote Crab Cricket Crow
Curlew Deer Dolphin Dormouse Dragonfly Duck Eagle Eel Elk Emu Ermine Ferret Firefly Flamingo Fox Frog Gannet
Gazelle Gibbon Giraffe Goldfinch Goose Grebe Grouse Gull Hamster Hawk Hedgehog Hummingbird Impala Jackrabbit Jaguar
Jay Junco Kangaroo Kingfisher Kiwi Koala Lapwing Lemur Leopard Lion Lizard Llama Lobster Loon Lorikeet Macaw Magpie
Manatee Mantis Mayfly Meerkat Minnow Mockingbird Mongoose Mussel Narwhal Nighthawk Nightingale Ocelot Octopus Okapi
Opossum Orca Oriole Ostrich Owl Oyster Panda Panther Parakeet Parrot Partridge Peacock Pelican Penguin Pheasant
Pigeon Porcupine Porpoise Possum Ptarmigan Rabbit Raccoon Reindeer Rhino Roadrunner Sandpiper Scallop Seahorse Seal
Shrew Shrimp Siskin Skylark Sloth Snipe Squirrel Starling Stingray Stork Swallow Swan Swordfish Tamarin Tanager Tern
Thrush Tiger Toucan Trout Tuna Urchin Wallaby Warbler Waxwing Whippet Wildebeest Woodpecker Yak Zebra
`);
