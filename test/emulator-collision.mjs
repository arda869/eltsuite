// Two writes to the same records at the same moment. When one has to give way, the real database says its
// transaction "has expired" and Google's library runs it again by itself. The emulator says it in other words, which
// the library doesn't know, so now and then the call fails here and nowhere else. This runs it again, as the library
// would. Any other error, and every wrong result, still fails the test.
const GAVE_WAY = /Transaction is invalid or closed/;
export async function likeTheRealDatabase(run, tries = 5) {
  for (let n = 1; ; n++) {
    try { return await run(); } catch (error) { if (n === tries || error.code !== 3 || !GAVE_WAY.test(error.message)) throw error; }
  }
}
