/**
 * Builds the SmartHire test form in your Google account.
 *
 * Route A (2 minutes):
 *   1. Go to https://script.google.com and click "New project".
 *   2. Delete everything in the editor, paste this whole file, and click Save.
 *   3. Pick `createSmartHireForm` in the function drop-down and click Run.
 *   4. Allow the permissions it asks for (it needs to create a Google Form in your Drive).
 *   5. Open the Execution log. It prints two links: the one to EDIT the form and the one to SEND to your friend.
 *
 * If Route A says "Failed to create new form", use Route B (see `fillThisForm` below): it fills a form you create by hand.
 * Tips for Route A: be signed in to only ONE Google account in the browser (a private window helps), and try a personal
 * @gmail.com account, because some school or work accounts have Google Forms switched off.
 *
 * The same questions are in QUESTIONNAIRE.md if you prefer paper or do not want to use Google.
 */

// The app's top 10 for the Data Analyst job (uploads/Job4) with the recommended weights, as listed in uploads/Job4/ANSWER_KEY.md.
// If you change the batch or the scoring, re-read the top 10 from the key and update this list.
var TOP10 = [
  'Ananya Deshmukh', 'Harsh Vardhan Tiwari', 'Jyoti Parmar', 'Arpit Dubey', 'Rohan Kulkarni',
  'Meghna Rao', 'Sneha Kapoor', 'Tanvi Saxena', 'Rahul Mehra', 'Farhan Ali'
];

var TASKS = [
  '1. Create an account and log in',
  '2. Create the Data Analyst job from the job description file',
  '3. Add the 25 resumes and wait until they are ready',
  '4. Say who the best match is and why the app ranks them first',
  '5. Make experience count for more and see what happens to the ranking',
  '6. Shortlist two candidates for an interview',
  '7. Find a resume that looks copied from the job description',
  '8. Turn on blind screening and say what changed',
  '9. Save the ranking to send to a manager'
];

var STATEMENTS = [
  'I could work out how to use SmartHire without instructions.',
  'I understood what the score for each candidate means.',
  'I understood why a candidate ranked where they did.',
  'The pages were clear and easy to move around.',
  'I trust the ranking enough to use it to decide who to call.',
  'I would use a tool like this in real screening.'
];

// ROUTE A: create a new form. If Google answers "Failed to create new form", use ROUTE B below instead.
function createSmartHireForm() {
  var form;
  try {
    form = FormApp.create('SmartHire test - tasks, ranking and feedback');
  } catch (e) {
    throw new Error('Google would not create a form from this account (' + e.message + '). ' +
      'Use Route B: make a blank form at https://forms.google.com, open its Apps Script (the three-dots menu, then Apps Script), paste this file there and run fillThisForm.');
  }
  buildForm_(form);
}

// ROUTE B: fill a form you made yourself. Steps:
//   1. Go to https://forms.google.com and start a Blank form (any title).
//   2. Open its script editor: the three-dots menu (top right) > Apps Script. (Older screens: Tools > Script editor.)
//   3. Paste this whole file there, Save, choose `fillThisForm`, and Run. Allow the permissions.
//   4. Go back to the form tab and reload: all the questions are there. Use "Send" to get the link for your friend.
// Anything already in that form is removed first.
function fillThisForm() {
  var form = FormApp.getActiveForm();
  var items = form.getItems();
  for (var i = items.length - 1; i >= 0; i--) {
    form.deleteItem(items[i]);
  }
  buildForm_(form);
}

function buildForm_(form) {
  form.setTitle('SmartHire test - tasks, ranking and feedback');
  form.setDescription(
    'Thank you for helping test SmartHire, a tool that ranks resumes for a job. We are testing the tool, not you: there are no wrong answers, ' +
    'and if something is confusing, that is exactly what we need to know.\n\n' +
    'You will use the app on a Data Analyst job with 25 sample resumes (folder "uploads/Job4"). You do not need to read all the resumes in advance. ' +
    'Takes about 45 minutes.'
  );
  form.setCollectEmail(false);
  form.setProgressBar(true);
  form.setShowLinkToRespondAgain(false);
  form.setConfirmationMessage('Thank you. Your answers have been recorded.');

  // ------------------------------------------------------------------ Part 1
  form.addSectionHeaderItem().setTitle('Part 1. About you').setHelpText('Takes one minute. Your name is optional.');
  form.addTextItem().setTitle('Your name or a nickname (optional)');
  form.addMultipleChoiceItem()
    .setTitle('Have you used resume screening or applicant tracking software before?')
    .setChoiceValues(['Never', 'A little', 'Regularly'])
    .setRequired(true);
  form.addMultipleChoiceItem()
    .setTitle('Have you read resumes to decide who to interview (as a recruiter, manager, or for a club or project)?')
    .setChoiceValues(['Never', 'A few times', 'Often or as my job'])
    .setRequired(true);

  // ------------------------------------------------------------------ Part 2
  form.addPageBreakItem()
    .setTitle('Part 2. Using the app')
    .setHelpText(
      'Whoever is with you gives you the tasks one at a time and does not help. For each task, say how it went. ' +
      'If you are doing this on your own, try each task without any help first.'
    );
  form.addGridItem()
    .setTitle('How did each task go?')
    .setRows(TASKS)
    .setColumns(['Finished on my own', 'Finished after a hint', 'Could not finish'])
    .setRequired(true);
  form.addMultipleChoiceItem()
    .setTitle('Which task was the hardest?')
    .setChoiceValues(TASKS.concat(['None, all were easy']))
    .setRequired(true);

  // ------------------------------------------------------------------ Part 3
  form.addPageBreakItem()
    .setTitle('Part 3. What you think of it')
    .setHelpText('Rate each statement from 1 (strongly disagree) to 5 (strongly agree).');
  for (var i = 0; i < STATEMENTS.length; i++) {
    form.addScaleItem()
      .setTitle(STATEMENTS[i])
      .setBounds(1, 5)
      .setLabels('Strongly disagree', 'Strongly agree')
      .setRequired(true);
  }

  // ------------------------------------------------------------------ Part 4
  form.addPageBreakItem()
    .setTitle('Part 4. Is the app\'s top 10 sensible?')
    .setHelpText(
      'First, in the app, make sure the weights are back to the recommended values (40 / 25 / 15 / 20) so the ranking is the standard one. ' +
      'Then open the job description and read the resumes of the app\'s top 10 candidates (just those ten, about 15 minutes). ' +
      'For each one, say whether you would invite them to interview for this Data Analyst job.'
    );
  form.addGridItem()
    .setTitle('Would you interview this candidate? (the app\'s top 10)')
    .setRows(TOP10)
    .setColumns(['Would interview', 'Maybe', 'Would not interview'])
    .setRequired(true);
  form.addParagraphTextItem()
    .setTitle('Did the app rank anyone in its top 10 too high? Who, and why?')
    .setRequired(false);
  form.addParagraphTextItem()
    .setTitle('Did you skim any resume outside the top 10 that deserved a place in it? Who, and why? (optional)')
    .setRequired(false);
  form.addParagraphTextItem()
    .setTitle('Did the "why" for a score (skills, experience, education, text match) make sense? What was missing?')
    .setRequired(false);

  // ------------------------------------------------------------------ Part 5
  form.addPageBreakItem().setTitle('Part 5. In your own words');
  form.addParagraphTextItem().setTitle('What was the most confusing moment?').setRequired(true);
  form.addParagraphTextItem().setTitle('What did you like most?').setRequired(true);
  form.addParagraphTextItem().setTitle('If you could change one thing, what would it be?').setRequired(true);
  form.addParagraphTextItem().setTitle('Anything else you want to tell us? (optional)').setRequired(false);

  Logger.log('EDIT the form (you):   ' + form.getEditUrl());
  Logger.log('SEND this to friends:  ' + form.getPublishedUrl());
}

// Quick check that your account can use Forms at all. Run it if Route A fails; if this fails too, use QUESTIONNAIRE.md instead.
function testFormsAccess() {
  var f = FormApp.create('test form - you can delete this');
  Logger.log('Forms works for this account: ' + f.getEditUrl());
}
