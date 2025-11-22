export const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms));

export const randomDelay = async (minMs: number, maxMs: number) => {
  const ms = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  await sleep(ms);
  return ms;
};
