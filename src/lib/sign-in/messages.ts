import type { FailureCode } from "./flow";

/** One plain sentence per failure, written so that a screenshot of it says what happened. */
export const FAILURES: Record<FailureCode, string> = {
  wallet_closed: "The wallet was closed or the request was refused, so nothing was signed.",
  wallet_error: "The wallet did not finish, and no transaction was found on Solana.",
  no_sol: "This wallet has too little SOL for the network fee.",
  app_silent: "The app sent nothing back within 2 minutes, and no transaction was found on Solana.",
  not_found: "The app sent the transaction, but Solana did not show it within 60 seconds.",
  number_expired: "Time is over: the number is valid for 5 minutes. Please start again.",
  wallet_changed: "The wallet was changed while signing in. Please start again with the wallet you want.",
  text_wrong_wallet: "Wrong wallet: the text was not signed by the wallet that is connected here.",
  tx_wrong_wallet: "Wrong wallet: the transaction was not signed by the wallet that is connected here.",
  tx_failed: "Solana refused the transaction, so it does not count.",
  tx_too_old: "The transaction is older than this sign-in, so it does not count.",
  tx_wrong_memo: "The transaction does not carry the number of this sign-in.",
  tx_extra: "The wallet added something to the transaction that the game did not ask for.",
  number_invalid: "The server does not know this number. Please start again.",
  wrong_secret: "This page does not hold the secret of this sign-in. Please start again.",
  cookie_lost: "The server gave the pass, but this app or browser did not keep it.",
  page_reloaded: "The page was loaded again while the wallet was open, so that sign-in was lost.",
  offline: "The game's server did not answer. Please check the connection.",
  rpc_error: "Solana could not be asked right now.",
  not_set_up: "Signing in is not set up yet.",
  other_site: "The request came from another website and was refused.",
  bad_request: "The server could not read the request.",
  internal: "The game's server had a problem.",
};

export const shortWallet = (wallet: string) => `${wallet.slice(0, 4)}…${wallet.slice(-4)}`;

/** "25 January" */
export const untilDay = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
