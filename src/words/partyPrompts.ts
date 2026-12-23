// Hand-picked random prompts: things most people at a party can describe,
// act out and guess. Generate prompt and the random fill draw from here.
//
// To add some: keep them well known across ages and countries, easy to act
// out or describe, and not mean about anyone. Duplicates (even with different
// capitals) fail the tests.
export const partyPrompts: readonly string[] = [
  // People
  "Albert Einstein", "Beyoncé", "Bruce Lee", "Charlie Chaplin", "Cleopatra",
  "Elvis Presley", "Freddie Mercury", "Leonardo da Vinci", "Lionel Messi", "Madonna",
  "Marilyn Monroe", "Michael Jackson", "Mozart", "Napoleon", "Oprah Winfrey",
  "Queen Elizabeth", "Serena Williams", "Shakespeare", "Steve Jobs", "Taylor Swift",
  "The Beatles", "Usain Bolt", "Van Gogh", "Walt Disney", "Abraham Lincoln",
  "Jackie Chan", "Dwayne Johnson", "Lady Gaga", "Bob Marley", "Mr. Bean",
  "Gordon Ramsay", "David Attenborough", "Picasso", "Marie Curie", "Santa Claus",
  "The Tooth Fairy", "Easter Bunny", "Cristiano Ronaldo", "Elton John", "Tiger Woods",

  // Characters
  "Batman", "Spider-Man", "Superman", "Wonder Woman", "Harry Potter",
  "Darth Vader", "Yoda", "Mickey Mouse", "Shrek", "SpongeBob",
  "Pikachu", "Mario", "Sherlock Holmes", "James Bond", "Frankenstein",
  "Dracula", "Cinderella", "Snow White", "Peter Pan", "Pinocchio",
  "Winnie the Pooh", "Homer Simpson", "Elsa", "Buzz Lightyear", "Gandalf",
  "Tarzan", "Robin Hood", "Captain Hook", "The Hulk", "Iron Man",
  "Scooby-Doo", "Garfield", "Kermit the Frog", "Godzilla", "King Kong",
  "The Grinch", "Rudolph", "Little Red Riding Hood", "Jack Sparrow", "Indiana Jones",

  // Films and shows
  "Titanic", "Jurassic Park", "The Lion King", "Star Wars", "Frozen",
  "Toy Story", "Finding Nemo", "Jaws", "The Wizard of Oz", "Home Alone",
  "Ghostbusters", "The Matrix", "Back to the Future", "Mamma Mia", "Squid Game",
  "Friends", "The Simpsons", "Game of Thrones", "Mean Girls", "Rocky",
  "E.T.", "Jumanji", "Cars", "Grease", "The Little Mermaid",
  "Mission Impossible", "Pirates of the Caribbean", "Minions", "Kung Fu Panda", "Barbie",
  "Avatar", "Inside Out", "Moana", "Aladdin", "Beauty and the Beast",

  // Animals
  "Giraffe", "Elephant", "Penguin", "Kangaroo", "Octopus",
  "Flamingo", "Sloth", "Gorilla", "Shark", "Dolphin",
  "Peacock", "Chameleon", "Panda", "Koala", "Crocodile",
  "Hedgehog", "Owl", "Jellyfish", "Squirrel", "Camel",
  "Zebra", "Bat", "Snail", "Spider", "Parrot",
  "Lobster", "Turtle", "Rooster", "Skunk", "Platypus",
  "Polar bear", "Goldfish", "Butterfly", "Bumblebee", "Mosquito",
  "Unicorn", "Dragon", "Mermaid", "T. rex", "Wolf",

  // Food and drink
  "Pizza", "Sushi", "Spaghetti", "Hamburger", "Hot dog",
  "Pancakes", "Popcorn", "Birthday cake", "Ice cream", "Chocolate",
  "Banana", "Pineapple", "Watermelon", "Coconut", "Lemon",
  "Avocado", "Broccoli", "Onion", "Garlic", "Chili pepper",
  "Pho", "Dumplings", "Tacos", "Croissant", "Pretzel",
  "Fortune cookie", "Bubble tea", "Coffee", "Champagne", "Milkshake",
  "Corn on the cob", "French fries", "Fried egg", "Peanut butter", "Bacon",
  "Gingerbread man", "Candy cane", "Marshmallow", "Doughnut", "Cotton candy",

  // Places
  "Eiffel Tower", "Great Wall of China", "Pyramids", "Statue of Liberty", "Big Ben",
  "Mount Everest", "Niagara Falls", "Grand Canyon", "Hollywood", "Las Vegas",
  "Disneyland", "Antarctica", "Sahara", "Amazon rainforest", "North Pole",
  "Paris", "Tokyo", "New York", "London", "Rome",
  "Hawaii", "Australia", "Egypt", "Venice", "Ha Long Bay",
  "Airport", "Hospital", "Library", "Zoo", "Beach",
  "Haunted house", "Casino", "Gym", "Dentist's office", "Space station",
  "Desert island", "Igloo", "Castle", "Volcano", "Moon",

  // Things
  "Toothbrush", "Umbrella", "Smartphone", "Selfie stick", "Lightsaber",
  "Magic wand", "Crystal ball", "Treasure map", "Message in a bottle", "Rubber duck",
  "Lava lamp", "Disco ball", "Trampoline", "Roller coaster", "Hot air balloon",
  "Submarine", "Helicopter", "Rocket", "Bicycle", "Skateboard",
  "Piano", "Guitar", "Drums", "Microphone", "Headphones",
  "Alarm clock", "Vacuum cleaner", "Washing machine", "Toaster", "Fridge",
  "Snowman", "Christmas tree", "Fireworks", "Balloon", "Piñata",
  "Sunglasses", "High heels", "Crown", "Wig", "Tuxedo",
  "Bow tie", "Backpack", "Passport", "Credit card", "Teddy bear",
  "Rubik's Cube", "Jigsaw puzzle", "Chess", "Lego", "Yo-yo",
  "Kite", "Boomerang", "Hammock", "Sandcastle", "Rainbow",
  "Tornado", "Lightning", "Earthquake", "Snowflake", "Black hole",

  // Activities
  "Yoga", "Karate", "Ballet", "Breakdancing", "Karaoke",
  "Surfing", "Skiing", "Ice skating", "Bowling", "Golf",
  "Fishing", "Camping", "Bungee jumping", "Skydiving", "Scuba diving",
  "Sleepwalking", "Snoring", "Sneezing", "Hiccups", "Yawning",
  "Taking a selfie", "Brushing your teeth", "Washing the dishes", "Walking the dog", "Changing a diaper",
  "Parallel parking", "Online shopping", "Binge-watching", "Doing laundry", "Ironing",
  "Moonwalk", "The floss", "The Macarena", "Limbo", "Tug of war",
  "Hide and seek", "Musical chairs", "Arm wrestling", "Thumb war", "Rock paper scissors",
  "Juggling", "Magic trick", "Card trick", "Hula hoop", "Jump rope",
  "Making a snow angel", "Blowing bubbles", "Building a snowman", "Popping popcorn", "Opening presents",

  // Jobs
  "Astronaut", "Firefighter", "Chef", "Pilot", "Doctor",
  "Dentist", "Teacher", "Lifeguard", "Mail carrier", "Plumber",
  "Clown", "Magician", "Mime", "Ninja", "Pirate",
  "Cowboy", "Detective", "Lumberjack", "Hairdresser", "Waiter",
  "Superhero", "Zombie", "Vampire", "Ghost", "Robot",
  "Alien", "Wizard", "Witch", "Knight", "Viking",

  // Sports and events
  "World Cup", "Olympics", "Super Bowl", "Marathon", "Tour de France",
  "Wedding", "Birthday party", "Baby shower", "Graduation", "Job interview",
  "First date", "Road trip", "Blind date", "Sleepover", "Talent show",
  "Lunar New Year", "Halloween", "Thanksgiving", "Valentine's Day", "New Year's Eve",
  "Christmas", "April Fools' Day", "Fashion show", "Red carpet", "Traffic jam",
]
