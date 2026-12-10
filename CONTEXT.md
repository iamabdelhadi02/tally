# Service

A simplified form builder a reviewer signs in to. Payments, subscriptions, and pricing plans are outside the service.

## Language

**Service**:
A simplified form builder whose scope is a reviewer signing in and creating a Form. Payments, subscriptions, and pricing plans are outside it.

**Account**:
The single login handed to the reviewer. It has an email and a password, there is no signup, and it is handed over with one Form already in the Form list that the Account did not create: the Form is titled Contact us and has a public link; its Questions, in order, are "Your name" (Short text, required), "Your message" (Long text, required), "How you heard about us" (Single choice, not required; Options in order: "A friend", "Web search", "Social media"), and "Your email" (Email, required); it has a Thank-you page that mentions the Question "Your name", with the words "Thanks for contacting us, " then the name they typed, then "!" and a second line "We'll be in touch today!"; three ordinary Submissions are already sent; and it follows every Form rule, so the Account can open it, edit it, and delete it, and a Respondent can open its public link.
_Avoid_: User

**Form**:
A titled document made of an ordered list of Questions; it must have a title before it can be saved, and that title is what the Form list shows and what a Respondent sees at the top of the Form. Creating a Form means the Account names it, adds Questions, and can open it again; deleting a Form removes that Form, its Questions, its Submissions, and its public link.

**Question**:
One entry in a Form's ordered list, with a prompt the Account types and exactly one of four kinds: Short text, Long text, Single choice, or Email. The Account can add a Question of a chosen kind to a Form, change its order in the list, and remove it; a Question may be required, and a Respondent cannot send a Submission while a required Question has no answer.

**Short text**:
A Question whose answer is one line of text.

**Long text**:
A Question whose answer is text that may run longer than one line.

**Single choice**:
A Question whose answer is one selection.

**Option**:
A labeled choice on a Single choice Question. The Account adds and removes Options; a Single choice has at least two Options, the Respondent selects exactly one, and there is no other Option.

**Email**:
A Question whose answer is an email address. An answer which is not an email address is refused.

**Form list**:
The screen the Account sees after login. Each row opens that same Form for editing and does not create another Form; creating a Form is the primary action, and the Account can delete a Form from the Form list.

**Public link**:
The address of one Form, where a Respondent opens it without an Account; it is not the address of the Service, and it works from the moment the Form is saved. If the Form has no Questions, the Respondent sees the title and cannot send a Submission.

**Respondent**:
A person who opens a Form through its public link. A Respondent has no Account.
_Avoid_: User

**Submission**:
The answers a Respondent sends for one attempt; each send creates its own Submission. The Account reads a Form's Submissions newest first, sees each Question's prompt with its answer, and can delete a Submission.

**Thank-you page**:
A later page of a Form that the Account writes; the Questions stay on the first page, a new Form has none until the Account adds one, and it may mention a Question so the Respondent sees the answer they gave in that spot, or a blank if that answer was left blank. After the Respondent sends a Submission, they see only the Thank-you page and are not sent to some other address; if the Form has no Thank-you page, they see one fixed sentence the Account does not write: "Thanks, your response has been sent."
_Avoid_: Confirmation, success page
