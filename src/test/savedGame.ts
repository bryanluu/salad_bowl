import { SAVE_VERSION, type SavedGame } from "../persistence/gameStorage.ts"

// A saved game in round 1: Team 1's turn just ended on Durian, with Team 2
// up next. For tests of what reads or restores saves.
export const savedGame: SavedGame = {
  version: SAVE_VERSION,
  config: {
    totalPlayers: 4,
    teams: [{ id: "a", name: "Team 1", players: 2 }, { id: "b", name: "Team 2", players: 2 }],
    timerSeconds: 60,
    wordsPerPlayer: 1,
    shuffleTeamOrder: false,
    hideWordsDuringEntry: true,
    generateAllWords: false,
    collectWordsFromPhones: false,
    limitWordsPerPhone: true,
    useCustomRoomCode: false,
    customRoomCode: "",
  },
  sourceWords: ["Banana", "Cherry", "Durian", "Elderberry"],
  teams: [{ id: "a", name: "Team 1", players: 2 }, { id: "b", name: "Team 2", players: 2 }],
  round: 1,
  turn: 1,
  playerUp: [1, 0],
  bowl: ["Cherry", "Elderberry"],
  currentWord: "Durian",
  wonWords: { a: ["Banana"], onTurn: ["Banana"] },
  scores: [{ id: "a", name: "Team 1", rounds: [] }, { id: "b", name: "Team 2", rounds: [] }],
  turnEnded: true,
  roundJustEnded: false,
}
