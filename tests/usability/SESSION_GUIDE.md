# Usability session guide

One session = one tester, about 45 minutes, in person (or on a screen share where the tester drives). Aim for 5 or more testers.
Target from the PRD: the dashboard is usable without documentation, **average rating of at least 4 out of 5**.

## Before the first session (you, 10 minutes)

1. Start the three parts: ML service (port 8000), API (`server/`, `npm start`) and the website (`npm run dev`). Wait about 10 seconds for the ML service to load its model.
2. Open `http://localhost:5173` in a clean browser window. Log out if you are logged in.
3. Put the test files where the tester can find them: the folder `uploads/Job4` (the job description `Job4_Data_Analyst_JD.txt` and 25 résumés). Do not show them `uploads/Job4/ANSWER_KEY.md`.
4. The form: the easiest way is `form.html` in this folder. Send the file to the tester (or open it on your laptop); they open it in any browser, answer, press "Finish", and send back the file it downloads. No Google account needed. Alternatives: `create_form.gs` builds a Google Form (see the top of that file), and `QUESTIONNAIRE.md` has the same questions on paper.
5. Print or open the observer sheet below.
6. Between testers: log out and delete the previous tester's job from the Jobs page (or use a new account each time, which the tasks already do).

## Order of the session (about 45 minutes; the tester does not read the résumés in advance)

1. **Part 1 of the form** (1 minute).
2. **The app tasks below (about 25 minutes).** You observe.
3. **Part 2 and 3 of the form** straight afterwards: how each task went, and the 1 to 5 ratings.
4. **Part 4: is the app's top 10 sensible? (about 15 minutes).** The tester sets the weights back to the recommended 40 / 25 / 15 / 20, reads the résumés of the app's top 10 only, and marks each one "would interview", "maybe" or "would not". This gives the Precision@10 figure: how many of the app's top 10 a person agrees with. The form lists the ten names from the answer key, so the app must be on its standard ranking for it to line up.
5. **Part 5 of the form:** the open questions.

A limit to state in the report: the tester sees the app's ranking before judging it, so they may lean towards agreeing. It measures how many of the top 10 a person finds reasonable. It does not measure good candidates the app ranked low.

## What to say to the tester (read it out)

> Thanks for helping. SmartHire is a tool that helps a recruiter rank résumés for a job. We are testing the tool, not you, so nothing you do can be wrong. If something is confusing, that is a problem with the tool and exactly what I need to know.
>
> Imagine you are a recruiter who has just been given a job description and a folder of twenty-five résumés. I will hand you a short list of things to do. I will not explain the app or help you, because I want to see what a new person would do alone. Please say out loud what you are thinking, what you expect to happen, and when you are unsure.
>
> It takes about 20 minutes. You can stop at any time. I will write down notes but not your name. The résumés are made up, so don't worry about privacy.

Do not say how the score works, where buttons are, or what a word means. If they ask, say: "What would you do if I weren't here?"

## Tasks (give them one at a time, on paper or read out)

Say "go" and start a timer for each. If a tester has made no progress for 3 minutes, mark it "failed", show them the way, and move on.

| # | Task as the tester hears it | Done when |
|---|---|---|
| 1 | Create an account and log in. | They are inside the app as a recruiter. |
| 2 | You need to hire a Data Analyst. Create a job using the description in the file `Job4_Data_Analyst_JD.txt`. | A job exists with a title, the description, and a list of required skills. |
| 3 | Add the twenty-five résumés from the folder to this job and wait until they are ready. | All 25 appear in the ranking. |
| 4 | Who is the best match? Tell me in your own words **why** the app ranks them first. | They name the top candidate and give at least one correct reason (skills matched, experience, education or text match). |
| 5 | You care much more about experience than about the keyword match. Change the app so that experience counts for more, and tell me what happened to the ranking. | Weights changed; they notice the order moved. |
| 6 | Pick two candidates you would call for an interview and mark them as such. | Two candidates are shortlisted. |
| 7 | Some résumés were written by copying the job description. Can you find one like that, or tell me how you would tell? | They use the keyword and meaning figures, or say they could not find it. (Stretch task: failing is normal.) |
| 8 | Your company wants fair screening, so recruiters should not see names or schools at first. Turn that on and tell me what changed. | Blind screening is on; they notice names are hidden. |
| 9 | Save the ranking so you can send it to a manager. | A PDF or CSV download starts. |

## Observer sheet (one per tester)

Tester number: ___  Role or background: ______________  Date: ______

| # | Finished alone? (Y / N / Y with a hint) | Minutes | Where they hesitated, what they said, wrong clicks |
|---|---|---|---|
| 1 |  |  |  |
| 2 |  |  |  |
| 3 |  |  |  |
| 4 |  |  |  |
| 5 |  |  |  |
| 6 |  |  |  |
| 7 |  |  |  |
| 8 |  |  |  |
| 9 |  |  |  |

Also note: anything they misunderstood about a score, words they did not know, things they expected that were not there, anything they liked.

## Questionnaire (give it after the tasks, before you discuss anything)

Rate each from 1 (strongly disagree) to 5 (strongly agree).

1. I could work out how to use SmartHire without instructions.
2. I understood what the score for each candidate means.
3. I understood why a candidate ranked where they did.
4. The pages were clear and easy to move around.
5. I trust the ranking enough to use it to decide who to call.
6. I would use a tool like this in real screening.

Then ask, out loud, and write the answers down:

- What was the most confusing moment?
- What was the one thing you liked most?
- If you could change one thing, what would it be?

## How to count it

- **Usability score:** the average of all six ratings across all testers. Report question 1 on its own as well, because it is the one that matches "usable without documentation".
- **Precision@10:** from Part 4, the share of the app's top 10 that the tester marked "would interview" (count "maybe" as half, and report both figures). The PRD target is 75% or more.
- **Task success:** for each task, how many testers finished alone, and the median time.
- **Problems:** list each confusing moment, how many testers hit it, and what you changed. Fix anything two or more testers hit.
- With only 5 testers the average is a rough guide, not a statistic. Say so in the report.

## Rules for you as the observer

- Stay quiet. Do not point at the screen or hint, even when it hurts to watch.
- Do not defend the app. If they say it is confusing, write it down and say "thanks, that is useful".
- Do not let them see the other testers' answers.
- Do not give the questionnaire until all tasks are finished.
