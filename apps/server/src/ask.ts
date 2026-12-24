import type { RequestHandler } from "express";
import type { createBallStore } from "./ballStore.js";
import { computeScore } from "./computeScore.js";
import type { LlmClient } from "./llm.js";

type BallStore = ReturnType<typeof createBallStore>;
type ActiveMatch = Awaited<ReturnType<BallStore["activeMatches"]>>[number];

function parseQuestion(body: unknown) {
  if (!body || typeof body !== "object" || Object.keys(body).length !== 1 ||
      !("question" in body) || typeof body.question !== "string") return;
  const question = body.question.trim();
  if (!question || [...question].length > 500 || /[\0\uD800-\uDFFF]/u.test(question)) return;
  return question;
}

function count(value: number, noun: string) {
  return `${value} ${noun}${value === 1 ? "" : "s"}`;
}

// Match the whole question so a familiar keyword cannot turn a prediction,
// historical question or injected instruction into a current-score request.
function verifiedAnswers(question: string, { match, score, lastBall }: ActiveMatch) {
  const query = question.toLowerCase().replace(/\s+/g, " ").replace(/[?.!]+$/, "");
  const { runs, wickets, overs, legalBalls, runRate } = score;
  const innings = match.currentInnings;
  if (/^(?:(?:what is|what's|show me|tell me) )?(?:the )?(?:current |live |match )?score(?: (?:right )?now)?$/.test(query)) {
    const result = `${runs}/${wickets} after ${overs} overs`;
    return [`Innings ${innings}: ${result}.`, `The score is ${result} in innings ${innings}.`];
  }
  if (/^(?:how many )?runs(?: have been scored| scored)?(?: so far| in the current innings)?$/.test(query)) {
    return [`The current innings has ${count(runs, "run")}.`, `Runs in innings ${innings}: ${runs}.`];
  }
  if (/^(?:how many )?wickets(?: have fallen| have been lost| down)?(?: so far| in the current innings)?$/.test(query)) {
    return [`The current innings has ${count(wickets, "wicket")}.`, `Wickets in innings ${innings}: ${wickets}.`];
  }
  if (/^(?:how many )?overs (?:have been )?completed(?: so far)?$/.test(query)) {
    const completed = Math.floor(legalBalls / 6);
    return [`The current innings has ${count(completed, "completed over")}.`, `Completed overs: ${completed}.`];
  }
  if (/^(?:how many )?overs(?: have been bowled| bowled)?(?: so far)?$/.test(query)) {
    return [`The current innings has reached ${overs} overs.`, `Overs in innings ${innings}: ${overs}.`];
  }
  if (/^(?:how many )?legal (?:balls|deliveries)(?: have been bowled| bowled)?(?: so far)?$/.test(query)) {
    return [`The current innings has ${count(legalBalls, "legal delivery")}.`, `Legal balls in innings ${innings}: ${legalBalls}.`];
  }
  if (/^(?:(?:what is|what's) )?(?:the )?(?:current )?run rate$/.test(query)) {
    return [`The current run rate is ${runRate} runs per over.`, `Run rate in innings ${innings}: ${runRate}.`];
  }
  if (/^(?:which innings is it|(?:what is |what's )?(?:the )?current innings)$/.test(query)) {
    return [`The current innings is ${innings}.`, `Innings ${innings} is in progress.`];
  }
  if (!lastBall) return;
  if (/^who bowled the last (?:ball|delivery)$/.test(query)) {
    return [`${lastBall.bowler} bowled the last delivery.`, `Last bowler: ${lastBall.bowler}.`];
  }
  if (/^who faced the last (?:ball|delivery)$/.test(query)) {
    return [`${lastBall.batter} faced the last delivery.`, `Last batter: ${lastBall.batter}.`];
  }
  const delivery = computeScore([lastBall]);
  if (/^how many runs(?: were scored)? on the last (?:ball|delivery)$/.test(query)) {
    return [`The last delivery yielded ${count(delivery.runs, "run")}.`, `Runs on the last ball: ${delivery.runs}.`];
  }
  if (/^what happened on the last (?:ball|delivery)$/.test(query)) {
    const outcome = `${count(delivery.runs, "run")} and ${count(delivery.wickets, "wicket")}`;
    return [`The last delivery yielded ${outcome}.`, `Last ball: ${outcome}.`];
  }
}

export function askHandler(store: BallStore, llm?: LlmClient): RequestHandler<{ id: string }> {
  return async (req, res) => {
    const question = parseQuestion(req.body);
    if (!question) {
      res.status(400).json({ error: "Invalid question" });
      return;
    }
    const [active] = await store.activeMatches(req.params.id);
    if (!active) {
      res.status(404).json({ error: "Match not found" });
      return;
    }
    const answers = verifiedAnswers(question, active);
    if (!answers) {
      res.json({ answer: "I can't answer that from the stored match data." });
      return;
    }
    let answer = answers[0];
    if (llm) {
      try {
        const result = await llm.answerQuestion(question, [...answers]);
        if (answers.includes(result.answer)) answer = result.answer;
      } catch {
        // The first SQL-derived answer remains available during provider failures.
      }
    }
    res.json({ answer });
  };
}
