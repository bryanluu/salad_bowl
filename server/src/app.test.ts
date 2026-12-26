import { beforeEach, describe, expect, it } from "vitest"
import { createApp } from "./app.ts"
import { openDatabase } from "./db.ts"

let app: ReturnType<typeof createApp>

// Every test starts with its own empty database.
beforeEach(() => {
  app = createApp(openDatabase(":memory:"))
})

describe("GET /health", () => {
  it("responds with status ok", async () => {
    const response = await app.request("/health")

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: "ok" })
  })
})

describe("CORS", () => {
  it("allows a listed origin", async () => {
    const response = await app.request("/health", {
      headers: { Origin: "https://allowed.example" },
    })

    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://allowed.example")
  })

  it("does not allow other origins", async () => {
    const response = await app.request("/health", {
      headers: { Origin: "https://other.example" },
    })

    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull()
  })

  // Before some requests, such as a JSON POST, the browser sends an OPTIONS
  // request to ask for permission. This is called a preflight.
  it("answers a preflight request", async () => {
    const response = await app.request("/health", {
      method: "OPTIONS",
      headers: {
        Origin: "https://allowed.example",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    })

    expect(response.status).toBe(204)
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://allowed.example")
    expect(response.headers.get("Access-Control-Allow-Methods")).toContain("POST")
    expect(response.headers.get("Access-Control-Allow-Headers")).toContain("content-type")
  })
})

function postRoom(body: string) {
  return app.request("/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  })
}

async function createTestRoom(): Promise<{ code: string; hostToken: string }> {
  const response = await postRoom(JSON.stringify({ wordLimit: 20 }))
  return (await response.json()) as { code: string; hostToken: string }
}

// Two phones' ids, as crypto.randomUUID() makes them.
const alice = "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed"
const bob = "9c5b94b1-35ad-49bb-b118-8e8fc24abf80"

function putWords(code: string, phoneId: string, words: unknown, players?: unknown) {
  return app.request(`/rooms/${code}/phones/${phoneId}/words`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ words, players }),
  })
}

function postClose(code: string, hostToken?: string) {
  return app.request(`/rooms/${code}/close`, {
    method: "POST",
    headers: hostToken === undefined ? {} : { Authorization: `Bearer ${hostToken}` },
  })
}

describe("POST /rooms", () => {
  it("responds with a code and a host token", async () => {
    const response = await postRoom(JSON.stringify({ wordLimit: 20 }))

    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({
      code: expect.stringMatching(/^[A-Z]{4}$/),
      hostToken: expect.any(String),
    })
  })

  it.each([
    "{}",
    '{"wordLimit":0}',
    '{"wordLimit":451}',
    '{"wordLimit":2.5}',
    '{"wordLimit":"20"}',
    "null",
    "not json",
  ])("rejects the body %s", async (body) => {
    const response = await postRoom(body)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: "invalid-word-limit" })
  })
})

describe("POST /rooms with a per-phone limit", () => {
  it("stores the limit", async () => {
    const { code } = await (await postRoom(JSON.stringify({ wordLimit: 20, phoneWordLimit: 5 }))).json() as {
      code: string
    }

    const response = await app.request(`/rooms/${code}`)

    expect(await response.json()).toMatchObject({ phoneWordLimit: 5 })
  })

  it.each(["0", "16", "2.5", '"5"', "null"])("rejects the limit %s", async (limit) => {
    const response = await postRoom(`{"wordLimit":20,"phoneWordLimit":${limit}}`)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: "invalid-phone-word-limit" })
  })
})

describe("POST /rooms with a chosen code", () => {
  it("creates the room with that code, in capitals", async () => {
    const response = await postRoom(JSON.stringify({ wordLimit: 20, code: "party" }))

    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ code: "PARTY" })
  })

  it.each(['"ABC"', '"AB-D"', '"PARTY25"', '"ABCDEFGHI"', "42", "null"])("rejects the code %s", async (code) => {
    const response = await postRoom(`{"wordLimit":20,"code":${code}}`)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: "invalid-room-code" })
  })

  it("responds with 409 while the code is in use", async () => {
    await postRoom(JSON.stringify({ wordLimit: 20, code: "PARTY" }))

    const response = await postRoom(JSON.stringify({ wordLimit: 20, code: "PARTY" }))

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: "room-code-in-use" })
  })
})

describe("GET /rooms/:code", () => {
  it("responds with the room, without its host token", async () => {
    const { code } = await createTestRoom()

    const response = await app.request(`/rooms/${code}`)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      code,
      wordLimit: 20,
      phoneWordLimit: null,
      status: "open",
      wordCount: 0,
    })
  })

  it("responds with 404 for an unknown code", async () => {
    const response = await app.request("/rooms/ABCD")

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: "room-not-found" })
  })
})

describe("POST /rooms/:code/close", () => {
  it("closes the room for its host", async () => {
    const { code, hostToken } = await createTestRoom()

    const response = await postClose(code, hostToken)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: "closed", words: [] })
  })

  it("returns every phone's prompts", async () => {
    const { code, hostToken } = await createTestRoom()
    await putWords(code, alice, ["Apple", "Banana"])
    await putWords(code, bob, ["Cherry"])

    const response = await postClose(code, hostToken)

    expect(await response.json()).toEqual({ status: "closed", words: ["Apple", "Banana", "Cherry"] })
  })

  it.each([undefined, "wrong"])("rejects the host token %s", async (hostToken) => {
    const { code } = await createTestRoom()

    const response = await postClose(code, hostToken)

    expect(response.status).toBe(403)
    expect(await response.json()).toEqual({ error: "wrong-host-token" })
  })

  it("responds with 404 for an unknown code", async () => {
    const response = await postClose("ABCD", "any-token")

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: "room-not-found" })
  })
})

describe("PUT /rooms/:code/phones/:phoneId/words", () => {
  it("saves the phone's prompts", async () => {
    const { code } = await createTestRoom()

    const response = await putWords(code, alice, ["Apple", " Banana "])

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ words: ["Apple", "Banana"] })
  })

  it("rejects an id that is not a UUID", async () => {
    const { code } = await createTestRoom()

    const response = await putWords(code, "not-a-uuid", ["Apple"])

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: "invalid-phone-id" })
  })

  it.each([
    ["not a list", "Apple"],
    ["a list with a number", ["Apple", 42]],
    ["a missing list", undefined],
  ])("rejects %s", async (_label, words) => {
    const { code } = await createTestRoom()

    const response = await putWords(code, alice, words)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: "invalid-words" })
  })

  it("lists prompts that are too short or too long", async () => {
    const { code } = await createTestRoom()

    const response = await putWords(code, alice, ["Apple", "ab"])

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ error: "invalid-words", words: ["ab"] })
  })

  it("responds with 400 above the per-phone limit", async () => {
    const response = await postRoom(JSON.stringify({ wordLimit: 20, phoneWordLimit: 1 }))
    const { code } = (await response.json()) as { code: string }

    const put = await putWords(code, alice, ["Apple", "Banana"])

    expect(put.status).toBe(400)
    expect(await put.json()).toEqual({ error: "too-many-words", phoneWordLimit: 1 })
  })

  it("allows more prompts from a phone that sends for more players", async () => {
    const response = await postRoom(JSON.stringify({ wordLimit: 20, phoneWordLimit: 1 }))
    const { code } = (await response.json()) as { code: string }

    const put = await putWords(code, alice, ["Apple", "Banana"], 2)

    expect(put.status).toBe(200)
    expect(await put.json()).toEqual({ words: ["Apple", "Banana"] })
  })

  it("responds with 400 to a players count that isn't a whole number from 1 to 10", async () => {
    const { code } = await createTestRoom()

    for (const players of [0, 11, 1.5, "2"]) {
      const put = await putWords(code, alice, ["Apple"], players)
      expect(put.status).toBe(400)
      expect(await put.json()).toEqual({ error: "invalid-players" })
    }
  })

  it("responds with 409 over the room's total", async () => {
    const response = await postRoom(JSON.stringify({ wordLimit: 2 }))
    const { code } = (await response.json()) as { code: string }
    await putWords(code, bob, ["Apple"])

    const put = await putWords(code, alice, ["Banana", "Cherry"])

    expect(put.status).toBe(409)
    expect(await put.json()).toEqual({ error: "room-full", spaceLeft: 1 })
  })

  it("responds with 409 and the duplicates", async () => {
    const { code } = await createTestRoom()
    await putWords(code, bob, ["Apple"])

    const response = await putWords(code, alice, ["apple", "Banana"])

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: "duplicate-words", words: ["apple"] })
  })

  it("responds with 409 once the room is closed", async () => {
    const { code, hostToken } = await createTestRoom()
    await postClose(code, hostToken)

    const response = await putWords(code, alice, ["Apple"])

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: "room-closed" })
  })

  it("responds with 404 for an unknown room", async () => {
    const response = await putWords("ABCD", alice, ["Apple"])

    expect(response.status).toBe(404)
    expect(await response.json()).toEqual({ error: "room-not-found" })
  })

  it("allows the GitHub Pages origin, like the other routes", async () => {
    const { code } = await createTestRoom()

    const response = await app.request(`/rooms/${code}/phones/${alice}/words`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://allowed.example",
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "Content-Type",
      },
    })

    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://allowed.example")
    expect(response.headers.get("Access-Control-Allow-Methods")).toContain("PUT")
  })
})

describe("GET /rooms/:code/phones/:phoneId/words", () => {
  it("responds with only this phone's prompts", async () => {
    const { code } = await createTestRoom()
    await putWords(code, alice, ["Apple"])
    await putWords(code, bob, ["Banana"])

    const response = await app.request(`/rooms/${code}/phones/${alice}/words`)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ words: ["Apple"] })
  })

  it("responds with an empty list for a phone that sent nothing", async () => {
    const { code } = await createTestRoom()

    const response = await app.request(`/rooms/${code}/phones/${alice}/words`)

    expect(await response.json()).toEqual({ words: [] })
  })

  it("responds with 404 for an unknown room", async () => {
    const response = await app.request(`/rooms/ABCD/phones/${alice}/words`)

    expect(response.status).toBe(404)
  })

  it("rejects an id that is not a UUID", async () => {
    const { code } = await createTestRoom()

    const response = await app.request(`/rooms/${code}/phones/nope/words`)

    expect(response.status).toBe(400)
  })
})

describe("PUT /reports/:id", () => {
  const report = { version: 1, build: "index-abc.js", outcome: "finished", turns: [] }

  function put(id: string, body: unknown, headers: Record<string, string> = {}) {
    return app.request(`/reports/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    })
  }

  it("saves a new report, then replaces it", async () => {
    const created = await put("game-1234", report)
    expect(created.status).toBe(201)
    expect(await created.json()).toEqual({ status: "saved" })

    const replaced = await put("game-1234", { ...report, outcome: "quit" })
    expect(replaced.status).toBe(200)
  })

  it("refuses an id that isn't 8 to 32 letters, digits or dashes", async () => {
    for (const id of ["short", "a".repeat(33), "game_1234", "game%201234"]) {
      const response = await put(id, report)
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ error: "invalid-report-id" })
    }
  })

  it("refuses a body that isn't a report", async () => {
    for (const body of ["not json", [], null, { build: "x" }, { version: 2, build: "x" }, { version: 1 }, { version: 1, build: "x".repeat(101) }]) {
      const response = await put("game-1234", body)
      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ error: "invalid-report" })
    }
  })

  it("refuses a report over 32 KB", async () => {
    const response = await put("game-1234", { ...report, padding: "x".repeat(33 * 1024) })

    expect(response.status).toBe(413)
    expect(await response.json()).toEqual({ error: "report-too-large" })
  })

  it("says so when a limit is reached", async () => {
    await put("game-1234", report)
    for (let i = 0; i < 20; i++) await put("game-1234", report)

    const response = await put("game-1234", report)
    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({ error: "too-many-updates" })
  })

  it("lets the app send one cross-origin", async () => {
    const response = await app.request("/reports/game-1234", {
      method: "OPTIONS",
      headers: {
        Origin: "https://allowed.example",
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "Content-Type",
      },
    })

    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("https://allowed.example")
    expect(response.headers.get("Access-Control-Allow-Methods")).toContain("PUT")
  })
})
