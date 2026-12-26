// Hand-picked random prompts: things most people at a party can describe,
// act out and guess. Generate prompt and the random fill draw from here.
//
// Every prompt has to work in all three rounds, and round 2 (charades) is
// the hard one: pick things with a pose, a move or a sound everyone knows
// (Elvis's hips, peeling a banana, the Statue of Liberty's torch). Leave out
// what can only be described: cities and countries, shows with no famous
// scene, people known only for their work, and colours or other ideas.
// Also keep them well known across ages and countries, and not mean about
// anyone. Duplicates (even with different capitals) fail the tests.
export const partyPrompts: readonly string[] = [
  // People
  "Albert Einstein", "Bruce Lee", "Charlie Chaplin", "Cleopatra", "Elvis Presley",
  "Freddie Mercury", "Marilyn Monroe", "Michael Jackson", "Napoleon", "Queen Elizabeth",
  "Shakespeare", "Usain Bolt", "Abraham Lincoln", "Jackie Chan", "Dwayne Johnson",
  "Mr. Bean", "Gordon Ramsay", "David Attenborough", "Santa Claus", "The Tooth Fairy",
  "Easter Bunny", "Cristiano Ronaldo", "Muhammad Ali", "Houdini", "Neil Armstrong",
  "Mozart", "Beyoncé", "Tarzan",

  // Characters
  "Batman", "Spider-Man", "Superman", "Wonder Woman", "Harry Potter",
  "Darth Vader", "Yoda", "Mickey Mouse", "Shrek", "SpongeBob",
  "Pikachu", "Mario", "Sherlock Holmes", "James Bond", "Frankenstein",
  "Dracula", "Cinderella", "Snow White", "Peter Pan", "Pinocchio",
  "Winnie the Pooh", "Homer Simpson", "Elsa", "Buzz Lightyear", "Gandalf",
  "Robin Hood", "Captain Hook", "The Hulk", "Iron Man", "Scooby-Doo",
  "Kermit the Frog", "Godzilla", "King Kong", "The Grinch", "Rudolph",
  "Little Red Riding Hood", "Jack Sparrow", "Indiana Jones", "Popeye", "Pac-Man",
  "Cookie Monster", "Humpty Dumpty", "Tinker Bell", "Mary Poppins", "Rapunzel",

  // Films
  "Titanic", "Jurassic Park", "The Lion King", "Star Wars", "Jaws",
  "The Wizard of Oz", "Home Alone", "Ghostbusters", "The Matrix", "Rocky",
  "E.T.", "Jumanji", "Grease", "Mission Impossible", "Kung Fu Panda",
  "Aladdin", "Minions", "Squid Game", "The Karate Kid", "Dirty Dancing",
  "Singin' in the Rain", "Top Gun", "The Hunger Games", "Free Willy", "Ice Age",

  // Animals
  "Giraffe", "Elephant", "Penguin", "Kangaroo", "Octopus",
  "Flamingo", "Sloth", "Gorilla", "Shark", "Dolphin",
  "Peacock", "Chameleon", "Panda", "Koala", "Crocodile",
  "Hedgehog", "Owl", "Jellyfish", "Squirrel", "Camel",
  "Zebra", "Bat", "Snail", "Spider", "Parrot",
  "Lobster", "Turtle", "Rooster", "Skunk", "Monkey",
  "Polar bear", "Goldfish", "Butterfly", "Bumblebee", "Mosquito",
  "Unicorn", "Dragon", "Mermaid", "T. rex", "Wolf",
  "Frog", "Snake", "Horse", "Seal", "Ostrich",
  "Woodpecker", "Pig", "Crab", "Cow", "Chicken",

  // Food and drink
  "Pizza", "Sushi", "Spaghetti", "Hamburger", "Hot dog",
  "Pancakes", "Popcorn", "Birthday cake", "Ice cream", "Chocolate",
  "Banana", "Pineapple", "Watermelon", "Coconut", "Lemon",
  "Onion", "Garlic", "Chili pepper", "Tacos", "Pretzel",
  "Fortune cookie", "Bubble tea", "Coffee", "Champagne", "Milkshake",
  "Corn on the cob", "French fries", "Fried egg", "Peanut butter", "Bacon",
  "Gingerbread man", "Candy cane", "Marshmallow", "Doughnut", "Cotton candy",
  "Bubble gum", "Lollipop", "Popsicle", "Jelly", "Hot sauce",

  // Places
  "Eiffel Tower", "Statue of Liberty", "Pyramids", "Mount Everest", "Great Wall of China",
  "Niagara Falls", "Venice", "Hawaii", "North Pole", "Disneyland",
  "Airport", "Hospital", "Library", "Zoo", "Beach",
  "Haunted house", "Casino", "Gym", "Desert island", "Igloo",
  "Castle", "Volcano", "Moon", "Elevator", "Escalator",
  "Car wash", "Swimming pool", "Movie theater", "Bouncy castle", "Water slide",

  // Things
  "Toothbrush", "Umbrella", "Smartphone", "Selfie stick", "Lightsaber",
  "Magic wand", "Crystal ball", "Treasure map", "Message in a bottle", "Rubber duck",
  "Disco ball", "Trampoline", "Roller coaster", "Hot air balloon", "Credit card",
  "Submarine", "Helicopter", "Rocket", "Bicycle", "Skateboard",
  "Piano", "Guitar", "Drums", "Microphone", "Headphones",
  "Alarm clock", "Vacuum cleaner", "Washing machine", "Toaster", "Fridge",
  "Snowman", "Christmas tree", "Fireworks", "Balloon", "Piñata",
  "Sunglasses", "High heels", "Crown", "Wig", "Bow tie",
  "Backpack", "Teddy bear", "Rubik's Cube", "Chess", "Lego",
  "Yo-yo", "Kite", "Boomerang", "Hammock", "Sandcastle",
  "Tornado", "Lightning", "Earthquake", "Snowflake", "Scissors",
  "Fire extinguisher", "Bubble wrap", "Slingshot", "Pogo stick", "Whoopee cushion",
  "Mousetrap", "Jack-in-the-box", "Remote control", "Hairdryer", "Chainsaw",

  // Activities
  "Yoga", "Karate", "Ballet", "Breakdancing", "Karaoke",
  "Surfing", "Skiing", "Ice skating", "Bowling", "Golf",
  "Fishing", "Camping", "Bungee jumping", "Skydiving", "Scuba diving",
  "Sleepwalking", "Snoring", "Sneezing", "Hiccups", "Yawning",
  "Taking a selfie", "Brushing your teeth", "Washing the dishes", "Walking the dog", "Changing a diaper",
  "Parallel parking", "Binge-watching", "Doing laundry", "Ironing", "Lifting weights",
  "Moonwalk", "The floss", "The Macarena", "Limbo", "Tug of war",
  "Hide and seek", "Musical chairs", "Arm wrestling", "Thumb war", "Rock paper scissors",
  "Juggling", "Magic trick", "Hula hoop", "Jump rope", "Riding a horse",
  "Making a snow angel", "Blowing bubbles", "Building a snowman", "Opening presents", "Milking a cow",
  "Stubbing your toe", "Brain freeze", "Swatting a fly", "Walking a tightrope", "Rowing a boat",

  // Jobs
  "Astronaut", "Firefighter", "Chef", "Pilot", "Doctor",
  "Dentist", "Teacher", "Lifeguard", "Mail carrier", "Plumber",
  "Clown", "Magician", "Mime", "Ninja", "Pirate",
  "Cowboy", "Detective", "Lumberjack", "Hairdresser", "Waiter",
  "Superhero", "Zombie", "Vampire", "Ghost", "Robot",
  "Alien", "Wizard", "Witch", "Knight", "Viking",
  "Sumo wrestler", "Referee", "Traffic cop", "Conductor", "Photographer",

  // Sports and events
  "World Cup", "Olympics", "Super Bowl", "Marathon", "Tour de France",
  "Wedding", "Birthday party", "Baby shower", "Graduation", "Job interview",
  "First date", "Road trip", "Blind date", "Sleepover", "Talent show",
  "Lunar New Year", "Halloween", "Thanksgiving", "Valentine's Day", "New Year's Eve",
  "Christmas", "Fashion show", "Red carpet", "Traffic jam", "Pillow fight",
]
