import { press, thisDevice } from "../device.ts"
import type { FeatureName } from "../flags.ts"

// The guest page's offer to add another player's prompts (SB-108), also
// named in the lobby's hint.
const addForSomeoneLabel = "Adding for someone without a device?"

// "1 prompt", "2 prompts".
function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`
}

// Cats, Cats and Dogs, or Cats, Dogs and Mice, as pieces: the names, with
// ", " and " and " between them. The names can be anything a caller will
// render, like a React element that makes them bold.
function listNames<Name>(names: readonly Name[]): (Name | string)[] {
  return names.flatMap((name, index) => {
    if (index === 0) return [name]
    return [(index === names.length - 1) ? " and " : ", ", name]
  })
}

// "Cats" and "Dogs": each in quotes, as one string.
function listWords(words: readonly string[]): string {
  return listNames(words.map((word) => `"${word}"`)).join("")
}

export const copy = {
  // The app's own OK/Cancel dialog (ConfirmDialog).
  dialog: {
    ok: "OK",
    cancel: "Cancel",
  },
  footer: {
    // Opens How to play, on every screen.
    helpLabel: "Help",
    quitConfirm: "Quit to the start screen? This game is kept: Resume picks it up at the start of this turn.",
    // For quitting before a game has started (setup, word entry): there's no
    // checkpoint for this game, so don't promise a resume.
    quitConfirmNoSave: "Quit and return to the start screen? Your progress won't be saved.",
    // The logo's name for screen readers: it goes back to the start screen,
    // or during a game (and setup) quits to it, asking first.
    homeLabel: "Salad Bowl: back to the start screen",
    quitLogoLabel: "Salad Bowl: quit to the start screen",
    quitLabel: "Quit",
    // Its speaker icon (and aria-pressed) say whether sound is on.
    soundLabel: "SFX",
    // Opens Playtesting, for testers (the debug flag on).
    playtestLabel: "Testing",
  },
  gameplay: {
    gotItButton: "Got it!",
    round: {
      1: { instructions: "Describe the prompt without saying it.", label: "Taboo" },
      2: { instructions: "Act out the prompt!", label: "Charades" },
      3: { instructions: "Say a single-word clue that is not the prompt.", label: "Password" }
    },
    roundCurtain: {
      beginButton: "Begin",
      // With the players flag, the player's name or number (SB-72, SB-107).
      readyPrompt: (team: string, player?: string) =>
        player === undefined ? `Ready, ${team}?` : `Ready, ${player} on ${team}?`,
      roundLabel: (roundNumber: number) => `Round ${roundNumber}`,
    },
    roundLabel: (number: number, type: string) => `Round ${number} · ${type}`,
    scoreboard: {
      button: {
        continue: "Continue",
        // Beside New game on the final scores: back to the start screen.
        home: "Home",
        newGame: "New game",
      },
      results: {
        // In pieces, around the names, so the screen can make them bold.
        final: <Name,>(winners: readonly Name[]) =>
          ((winners.length > 1) ? [...listNames(winners), " tied..."] : [winners[0], " wins! 🎉"]),
        preliminary: <Name,>(winners: readonly Name[]) =>
          ((winners.length > 1) ? [...listNames(winners), " are tied."] : [winners[0], " is leading 👀"]),
      },
      tableHeader: {
        round: (round: number) => `R${round}`,
        team: "Team",
        total: "Total"
      },
      title: (round: number) => (round < 3 ? "Scores so far" : "Final scores"),
    },
    skipButton: "Skip",
    timeRemainingLabel: (formatted: string) => `Time remaining: ${formatted}`,
    title: "Current turn",
    turnCurtain: {
      // Starting the next turn takes two presses ("Double-tap to go", then
      // "Tap again to go"), so a stray tap can't start it.
      goButton: (roundEnded: boolean) => `Double-${press} to ${roundEnded ? "continue" : "go"}`,
      pressAgainButton: (roundEnded: boolean) =>
        `${press === "tap" ? "Tap" : "Click"} again to ${roundEnded ? "continue" : "go"}`,
      readyPrompt: (team: string, player?: string) =>
        player === undefined ? `Next player on ${team}, ready?` : `${player} on ${team}, ready?`,
      resultLabel: (count: number) => `You got ${count} correct.`,
      roundOverLabel: (round: number) => `Round ${round} finished!`,
      turnOverLabel: "Turn over!",
    },
    turnIndicator: (team: string, player?: string) =>
      player === undefined ? `${team}'s turn` : `${team} · ${player}`,
    // A player the host didn't name, by their number within the team.
    playerNumber: (number: number) => `Player ${number}`,
    // Swipe card: the blurred text on the card behind the prompt. It's
    // blurred past reading, and only there to look like a prompt; the real
    // next prompt isn't drawn until this one is scored or skipped.
    nextCardPlaceholder: "Next prompt",
    // Under the last prompt, beside an empty bowl.
    emptyBowl: "Empty!",
    wordsLeft: (count: number) => `${plural(count, "prompt", "prompts")} left`,
    // Under the turn, on computers: the arrow keys skip and score.
    keysHint: "Or press ← to skip, → when they got it",
  },
  // The How to play dialog (HowToPlayDialog): the rules, for new players,
  // from the start screen or the footer's Help.
  howToPlay: {
    title: "How to play",
    intro: "Everyone secretly writes prompts into a shared bowl: people, places, things, film titles. Teams take turns guessing them, over three rounds.",
    setupTitle: "Before the game",
    setup: (fromPhones: boolean) => [
      "Choose the players, the teams and how long a turn lasts.",
      fromPhones
        ? "Everyone adds a few prompts: on this phone, passing it around, or on their own phones from a QR code."
        : "Everyone adds a few prompts, passing this phone around.",
      "Keep them secret, and pick things others can guess.",
    ],
    turnTitle: "A turn",
    turn: [
      "One player holds the phone and gives clues. Their team guesses.",
      "When they get it, tap Got it! (or swipe right) for a point, and the next prompt shows.",
      "Stuck? Skip it (or swipe left): it goes back in the bowl. The last prompt can't be skipped.",
      "When time runs out, pass the phone to the next team.",
    ],
    roundsTitle: "Three rounds",
    roundsIntro: "A round ends when the bowl is empty. Then every prompt goes back in for the next round.",
    roundsOutro: "The prompts stay the same, so remember them: they get easier to guess.",
    winTitle: "Winning",
    win: "A point for every prompt guessed. The team with the most after round 3 wins.",
    closeButton: "Got it",
    // On the start screen, under Play.
    startLink: "How to play",
  },
  // SB-111: for testers, from the footer's Testing link. Which features are
  // listed comes from the flags, so it stays right as flags come and go.
  playtest: {
    title: "Playtesting",
    intro: "Thanks for testing! Play as you normally would, and keep a few notes for Bryan.",
    featuresTitle: "Testing this game",
    noFeatures: "Nothing new this game: just play, and note anything odd.",
    // A/B features are switched at random as each game starts.
    abIntro: "Some features are switched on or off at random for each game, to compare the two. Notes on how each felt help most.",
    state: (on: boolean | undefined) => on === undefined ? "Decided when the game starts" : on ? "On this game" : "Off this game",
    abBadge: "A/B",
    duringTitle: "During the game",
    during: [
      "Use the same phone and browser all evening, not a private tab, so the game's log is kept.",
      "Jot down anything confusing, anything that broke, and roughly when.",
    ],
    // SB-118: what this phone sends Bryan by itself, and whether the last
    // send worked.
    reports: {
      title: "Game reports",
      body: "When a game ends or is quit, this phone sends Bryan a short report: the settings, how each turn went, and the phone model. Never your prompts or anyone's names.",
      sent: "Last game's report sent",
      failed: "The last report didn't go through. It'll try again after the next round, or when you next open the game.",
    },
    afterTitle: "Afterwards",
    after: [
      "Send Bryan your notes. The game reports reach him by themselves.",
      "Only if he asks for the debug log: open the test settings (or hold the salad bowl logo for 5 seconds), and under Debug log, tap Download.",
      "On iPhone, the file is in the Files app, under Downloads.",
    ],
    settingsLink: "Open the test settings",
    closeButton: "Got it",
  },
  gameSetup: {
    collectWordsFromPhonesLabel: "Allow prompts from other devices?",
    limitWordsPerPhoneLabel: (count: number) => `Limit each device to ${count} prompts?`,
    // SB-108: devices besides this one. Fewer than the other players means
    // some have no device, and another device adds their prompts.
    devicesLabel: "Other devices",
    devicesHelp: (withoutDevice: number, limited: boolean) =>
      withoutDevice === 0 ? "One for each player besides you"
        : limited ? `${plural(withoutDevice, "player has", "players have")} none: another device adds theirs`
        : `${plural(withoutDevice, "player has", "players have")} none: any device can add theirs`,
    customRoomCode: {
      available: "This code is free.",
      checking: "Checking the code…",
      inputLabel: "Room code",
      label: "Custom room code?",
      placeholder: "e.g. PARTY",
      unreachable: `Couldn't check the code. You can still start, but prompts will be added on ${thisDevice}.`,
    },
    errors: {
      "duplicate-team-name": "Team names must be unique.",
      "insufficient-players-per-team": "Each team needs at least 2 players.",
      "invalid-configuration": "Add at least one team and one player.",
      "invalid-team-name": "Give every team a name.",
      "room-code-in-use": "That room code is in use. Try another.",
      "room-code-invalid-characters": "Use only letters in the room code.",
      "room-code-wrong-length": "The room code must be 4–8 letters.",
      "too-many-players": "You have more players on teams than in total.",
      "unassigned-players": "Put every player on a team to start.",
    },
    generateAllWordsLabel: "Randomly generate all prompts?",
    hideWordsDuringEntryLabel: "Hide prompts during entry?",
    numberOfTeamsLabel: "Number of teams",
    setupStatus: (assigned: number, total: number) => `${assigned} out of ${total} players assigned`,
    shuffleTeamOrderLabel: "Random team order?",
    // Starting the game itself comes later: in the lobby, or on word entry.
    startButton: "Create game",
    // Settings are kept through a reload, so this is the way back to the
    // defaults.
    resetButton: "Reset to defaults",
    // What each stepper changes, read out by screen readers in its buttons'
    // names, like "Increase total players".
    stepperNames: {
      numberOfTeams: "number of teams",
      teamPlayers: (teamNumber: number) => `team ${teamNumber} players`,
      timer: "timer",
      totalPlayers: "total players",
      wordsPerPlayer: "prompts per player",
      devices: "other devices",
    },
    teamNamePlaceholder: (teamNumber: number) => `Team ${teamNumber}'s name`,
    // SB-107: names for each team's players, under the team's row.
    playerNames: {
      // Each field's name, like "Player 4 on Team 2", numbered through all
      // the teams (SB-115). The team's number when it has no name yet.
      label: (team: string | number, number: number) =>
        `Player ${number} on ${typeof team === "number" ? `Team ${team}` : team}`,
      toggle: "Name players",
    },
    timerLabel: "Timer",
    timerUnit: "s",
    title: "Game setup",
    totalPlayersHelp: (maxTeams: number, minPlayers: number) => `Up to ${maxTeams} teams · min ${minPlayers} players each`,
    totalPlayersLabel: "Total players",
    wordsPerPlayerLabel: "Prompts / player",
    // Under prompts per player: the bowl's size, so nobody does the sum.
    bowlTotal: (prompts: number) => `${prompts} prompts in the bowl`,
    // Under the timer (src/estimate/gameLength.ts): a turn's prompts, and the game's length.
    timeEstimate: (promptsPerTurn: number, minutes: number) =>
      `About ${plural(promptsPerTurn, "prompt", "prompts")} a turn · ${minutes} min a game`,
  },
  // Typing the code the host reads out, instead of scanning.
  joinCode: {
    button: "Join",
    inputLabel: "Room code",
    placeholder: "Room code",
    // In the field, as the code is typed: "3/8".
    count: (length: number, max: number) => `${length}/${max}`,
    lengthHint: (min: number, max: number) => `${min} to ${max} letters`,
  },
  start: {
    button: "Play",
    // With phones games on, Play becomes Host game, beside Join game.
    hostButton: "Host game",
    joinButton: "Join game",
    logoAlt: "Cartoon of a smiling salad bowl",
    // Replaces Play when a save exists, so it can't be mistaken for resuming.
    newGameButton: "New game",
    resumeButton: "Resume game",
    replaceSaveConfirm: "Start a new game? This will replace your saved game.",
    // The page reloaded (or the browser closed) during a turn. Cancel stays
    // on the start screen, where Resume still works. (Between turns, a
    // reload goes straight back without asking: nothing is lost.)
    reloadMidTurnConfirm: "The page reloaded mid-turn, so this turn's progress is lost. Start this turn again? (Cancel returns to Start.)",
    title: "Salad Bowl"
  },
  stepper: {
    decreaseLabel: (name: string) => `Decrease ${name}`,
    increaseLabel: (name: string) => `Increase ${name}`,
    valueLabel: (name: string) => name.charAt(0).toUpperCase() + name.slice(1),
  },
  // The hidden flags page (`?flags`), for testing unreleased features.
  flags: {
    title: "Feature flags",
    hint: "Hidden features, for testing. Changes apply to this browser only. Saving reloads the game.",
    labels: {
      phones: "Devices",
      swipeCard: "Swipe card",
      flagsShortcut: "Flags shortcut",
      debug: "Debug mode",
      editInPlace: "Edit in place",
      rankScores: "Rank the scores",
      abTest: "A/B test",
      players: "Players",
      sharedPhones: "Shared phones",
    },
    descriptions: {
      phones: "Collect prompts from guests' devices, with a room code and QR code.",
      swipeCard: "Swipe the prompt card itself to score or skip, instead of the slider.",
      flagsShortcut: "Hold the salad bowl logo for 5 seconds to open this page.",
      debug: "Record what happens on this device, for playtests. Players see no difference.",
      editInPlace: "Type prompts at the end of the list, and change one in its own row.",
      rankScores: "Score tables list teams by score, highest first, instead of in setup's order.",
      abTest: "Each new game turns the A/B features on or off at random. Their own switches are ignored meanwhile.",
      players: "Name the player whose turn it is: Player 4 on Team 2, or a name from setup's Name players. Players are numbered through the teams, and each team's players take turns in order.",
      sharedPhones: "A phone can add prompts for players without one.",
    },
    // SB-111: what testers should notice about each feature, in the
    // Playtesting dialog. Every feature flag needs one, or the build fails.
    watchFor: {
      phones: "Did guests manage to join with the QR code or room code and add their prompts? Note anyone who got stuck.",
      swipeCard: "Did swiping the card to score or skip feel natural? Note any swipes that went the wrong way.",
      editInPlace: "Adding prompts: was it easy to type them and to fix one? When on, new prompts go in the list's last row and a tapped one changes in its row.",
      rankScores: "The score tables: were they easy to follow? When on, teams are listed by score; when off, in setup's order.",
      players: "Did naming the player (“Player 4 on Team 2”, or the names from setup) help everyone know whose turn it was? Was naming players in setup worth it? Note any mix-ups.",
      sharedPhones: "If someone had no phone, did adding their prompts from another phone work? Note anything confusing about Other devices in setup.",
    } satisfies Record<FeatureName, string>,
    source: {
      build: (on: boolean) => `${on ? "On" : "Off"} by default`,
      override: (on: boolean, defaultOn: boolean) =>
        `${on ? "On" : "Off"} in this browser (default: ${defaultOn ? "on" : "off"})`,
    },
    saveButton: "Save",
    resetAllButton: "Reset all to defaults",
    unsaved: "Unsaved changes",
    saveFailed: "Couldn't save: this browser's storage is off.",
    reloading: "Saved. Reloading…",
    backLink: "Back to the game",
    // Only with the debug flag on (src/debug/).
    debugLog: {
      title: "Debug log",
      count: (entries: number) => `${plural(entries, "entry", "entries")} recorded on this device.`,
      // Games not yet downloaded or copied, of the last `kept` this device keeps.
      unsavedGames: (games: number, kept: number) => games === 0
        ? "Every game is downloaded."
        : `${plural(games, "game", "games")} not downloaded yet. Only the last ${kept} are kept.`,
      downloadButton: "Download",
      copyButton: "Copy",
      clearButton: "Clear",
      clearConfirm: "Clear the debug log on this device?",
      copied: "Copied.",
      copyFailed: "Couldn't copy: try Download instead.",
      cleared: "Cleared.",
      // Restoring a checkpoint: a full game save the log took, from this
      // device or another device's download.
      restoreTitle: "Restore a checkpoint",
      fromThisDevice: "From this device's log.",
      fromFile: (name: string) => `From ${name}.`,
      notALog: "That file isn't a debug log.",
      checkpointLabel: "Checkpoint",
      // Groups the checkpoints by game, by when it started.
      gameFrom: (time: string) => `Game from ${time}`,
      earlierGame: "An earlier game",
      noCheckpoints: "No checkpoints to restore.",
      otherVersions: (count: number) =>
        `${plural(count, "checkpoint", "checkpoints")} from another version of the game can't be restored.`,
      restoreButton: "Restore",
      restoreConfirm: (checkpoint: string) => `Replace the saved game with ${checkpoint}, and go to it?`,
      loadFileButton: "Load a file",
      thisDeviceButton: "Use this device's log",
    },
  },
  // The page a guest's phone opens from the host's QR code, join link or code.
  guest: {
    // Without the editInPlace flag: under the field while a saved prompt is
    // being changed.
    editing: (word: string) => `Editing “${word}”.`,
    cancelEditButton: "Cancel",
    // Only after the start screen's Join game, not a scanned QR code: on the
    // closed, not found and unreachable messages, and on the prompt page.
    returnButton: "Return to start",
    exitButton: "Exit",
    // SB-108: adding prompts for players without a device too.
    sharing: {
      addButton: addForSomeoneLabel,
      label: "Players on this device",
      stepperName: "players on this device",
    },
    counter: {
      // Each phone can add up to `limit`.
      limited: (count: number, limit: number) => {
        if (count === 0) return `Up to ${plural(limit, "prompt", "prompts")}`
        if (count >= limit) return `${count} added · max reached`
        return `${count} added · max ${limit}`
      },
      // No per-phone limit: `space` is what this phone can fill in the bowl.
      open: (count: number, space: number) => {
        if (count >= space) return count === 0 ? "Bowl full" : `${count} added · bowl full`
        if (count === 0) return `Room for ${plural(space, "prompt", "prompts")}`
        return `${count} added · ${plural(space - count, "spot", "spots")} left`
      },
    },
    closed: {
      // Also shown once the game is over, or the room expired: a phone
      // can't tell these apart.
      message: "This bowl is closed: the game has started or already ended. For a new game, scan the host's new QR code, or type its code.",
      title: "Prompts are locked",
    },
    errors: {
      "duplicate-words": (words: readonly string[]) =>
        `Someone already tossed in ${listWords(words)}. Swap ${words.length === 1 ? "it" : "them"} for something else.`,
      "invalid-words": (words: readonly string[]) =>
        `${listWords(words)} can't be used. Check the length and try again.`,
      "room-full": (spaceLeft: number) => spaceLeft === 0
        ? "The bowl is already full, so the host has all the prompts they need."
        : `The bowl only has room for ${spaceLeft} from ${thisDevice}. Remove some to save your list.`,
      "too-many-words": (limit: number) => `Each device can add up to ${limit}. Remove some to save your list.`,
    },
    hint: "Prompts lock when the host starts the game.",
    loading: "Finding the game…",
    notFound: {
      message: "Check the room code with the host and type it again, or scan the QR code.",
      title: "Game not found",
    },
    retryButton: "Retry",
    roomLabel: (code: string) => `Room ${code}`,
    status: {
      failed: "Not saved. Check your connection and retry.",
      saved: "Saved! You can still change them until the game starts.",
      saving: "Saving…",
    },
    title: "Toss in your prompts!",
    unreachable: {
      message: "Check your connection and try again.",
      retryButton: "Try again",
      title: "Can't reach the game",
    },
  },
  // The host's screen while players add prompts from their phones.
  lobby: {
    // Leaves the lobby the way the footer's Quit does (with its confirmation),
    // where people will look for it.
    cancelButton: "Cancel game",
    // Leaving the lobby (Cancel game, or the footer's Quit): no game has
    // started, so all that's lost is the room and the prompts in it.
    cancelConfirm: "Are you sure? This closes the room, and the prompts in it are discarded.",
    // Gives up on the room: every prompt is added on the host's phone instead.
    addHereButton: `Fill the bowl on ${thisDevice}`,
    addHereConfirm: `Prompts from other devices won't be used. Fill the bowl on ${thisDevice} instead?`,
    addHereNote: "Prompts from other devices won't be used.",
    // Before the server's first answer.
    checking: "Checking for prompts…",
    // The join code and the host's own prompts are never on screen together.
    tabs: {
      join: "Join code",
      label: "Lobby",
      own: "My prompts",
    },
    // A room from before a reload that has since expired.
    closed: "This room is closed to new prompts. You can still start with the ones in.",
    count: (count: number, limit: number) => `${count} of ${limit} prompts in`,
    // SB-113: setup said some players have no device. With each device
    // limited, someone takes their share with the guest page's offer;
    // otherwise any device can just add more.
    withoutDevice: (players: number, limited: boolean) =>
      `${plural(players, "player has", "players have")} no device: ` + (limited
        ? `on another phone, tap “${addForSomeoneLabel}” to add theirs.`
        : "anyone can add theirs."),
    startButton: "Start game",
    // The bowl isn't full yet: random prompts will fill the rest.
    startAnywayButton: "Start game anyway",
    startFailed: `Can't reach the server, so the prompts sent from devices can't be fetched. Try again, or fill the bowl on ${thisDevice}.`,
    // The host's phone is a player too: its prompts go in like a guest's.
    ownPrompts: {
      gone: "This room has closed, so your prompts can't be added.",
      hint: "Start game waits until yours are saved.",
      loading: "Loading your prompts…",
      retryButton: "Try again",
      unreachable: "Couldn't load your prompts.",
    },
    // A prompt the host added is still on its way to the server.
    savingOwn: "Saving your prompts…",
    // Fewer prompts than the bowl holds: random ones fill the rest.
    startShortConfirm: (count: number, limit: number) =>
      `Only ${count} of ${limit} prompts are in. Fill the other ${limit - count} with random prompts and start?`,
    starting: "Starting…",
    title: "Waiting for prompts",
    unreachable: "Can't reach the server right now. Still trying…",
  },
  wordEntry: {
    addButton: "Add prompt",
    // The button under the list while a prompt is being changed in its row.
    saveEditButton: "Save change",
    // The × in the prompt field.
    clearInputButton: "Clear the field",
    // The × in the field while a prompt is being changed: it goes back as it was.
    cancelEditButton: "Stop editing",
    counter: (count: number, total: number) => `${count} of ${total} in the bowl`,
    errors: {
      duplicate: "Already in the bowl.",
      empty: "Type something first — even a quip counts.",
      "not-enough-words": "Please add more prompts.",
      "too-many-words": "Too many prompts, please remove some.",
    },
    generateButton: "Generate prompt",
    // The generate button's second press: it adds the prompt it put in the field.
    addGeneratedButton: "Add this prompt",
    // Hiding is on, and the phone goes from player to player.
    hiddenWords: "Earlier prompts are hidden 🙈 Yours show here until you tap Done.",
    // The bowl is full, so this player is the last.
    hiddenWordsLast: "Earlier prompts are hidden 🙈 Yours show here until you start the game.",
    // The player is done: their prompts hide, and the phone goes to the next.
    passButton: "Done",
    // SB-116, with the players flag: whose prompts these are, by name or
    // number, with their team (and number, when named) under it.
    playerTitle: (player: string) => `${player}'s prompts`,
    playerHint: (team: string, number?: number) => number === undefined ? team : `${team} · Player ${number}`,
    // SB-116: after Done, the phone shows who to pass it to, and the next
    // player starts with two presses so a stray tap can't skip them.
    pass: {
      done: (player: string) => `${player} is done`,
      title: (player: string) => `Pass to ${player}`,
      goButton: `Double-${press} to start`,
      pressAgainButton: `${press === "tap" ? "Tap" : "Click"} again to start`,
    },
    // The bowl is full: the last player starts the game.
    startButton: "Start game",
    turnCounter: (count: number, share: number, bowlCount: number, bowlSize: number) =>
      `${count} of your ${share} · ${bowlCount} of ${bowlSize} in the bowl`,
    inputLabel: "Prompt",
    // Short enough to show whole beside the field's button on a phone.
    placeholder: "Something to guess",
    editLabel: (word: string) => `Edit ${word}`,
    removeLabel: "Remove prompt",
    room: {
      // Under the QR code, over the code itself.
      codeLabel: "Or enter this code",
      codeTaken: `That room code was just taken, so add prompts on ${thisDevice}.`,
      copiedLabel: "Copied!",
      copyCodeLabel: (code: string) => `Copy room code ${code}`,
      creating: "Setting up a room…",
      failed: `Couldn't set up a room, so add prompts on ${thisDevice}.`,
      // The host chose to fill the bowl on this phone when the server was unreachable.
      givenUp: `Filling the bowl on ${thisDevice}: pass it around so everyone can add prompts.`,
      help: "Scan the QR code, or enter the code under Join game, to add prompts.",
      qrLabel: (code: string) => `QR code to join room ${code}`,
    },
    title: "Toss in your prompts!",
  },
} as const

