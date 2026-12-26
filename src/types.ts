export type ScreenId = "start" | "word-entry" | "game-setup" | "gameplay"

export type Word = string

export const minWordLength = 3
export const maxWordLength = 50

export interface WordSource {
  // The maximum number of words this bowl can hold
  maxWords: number
  // Adds a word to the bowl. Returns false if rejected (e.g. duplicate, empty).
  addWord(word: Word): boolean
  // Removes a word from the bowl. Returns false if the word wasn't found.
  removeWord(word: Word): boolean
  // Changes a word, keeping its place. Returns false if the old word wasn't
  // found or the new one is rejected, as addWord would (the old word aside).
  replaceWord(oldWord: Word, newWord: Word): boolean
  // Returns all words in the bowl
  getWords(): readonly Word[]
  // Count words in the bowl
  count(): number
}

export interface Team {
  id: string
  name: string
  players: number
  // SB-107: names for the team's players, in turn order, with the players
  // flag. Blank or missing names show as "Player 2". Can be longer than
  // `players`, so taking a player away and back keeps their name.
  playerNames?: string[]
}

export interface GameConfig {
  totalPlayers: number
  teams: Team[]
  timerSeconds: number
  wordsPerPlayer: number
  shuffleTeamOrder: boolean
  hideWordsDuringEntry: boolean
  generateAllWords: boolean
  // Players add prompts from their own phones, using a room code.
  collectWordsFromPhones: boolean
  // Each phone can send only one player's share (wordsPerPlayer). Off lets
  // people share a phone: one phone can send up to the space left.
  limitWordsPerPhone: boolean
  // The host picks the room code instead of getting a random one.
  useCustomRoomCode: boolean
  // Kept while useCustomRoomCode is off, so ticking it again restores it.
  customRoomCode: string
  // Players with no device of their own, for prompts from other devices
  // (SB-108): another device adds their prompts. Left out means none, so
  // the other devices follow the players, one each besides the host's.
  playersWithoutDevice?: number
}

export type Round = 1 | 2 | 3

export interface TeamScore {
  id: string
  name: string
  rounds: number[]
}

export type Scores = TeamScore[]
