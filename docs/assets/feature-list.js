export default [
  {
    "id": "production-request-per-api",
    "name": "Production requests for each API",
    "description": "A production credentials request covers the APIs you choose, and each API gets its own outcome, because the Data Access Team review each API in an application. You can ask for more of an application's APIs later, with your earlier answers filled in. On the application page, the Production section lists the APIs in a table with each one's status and what you can do next, and its production subscription key folded under it once made. With 'Get production credentials yourself' on, an admin records a decision on each API in turn, can leave one not decided yet, and checks them all before anything is saved; the requester gets one email for each decision made, listing its APIs.",
    "default": false
  },
  {
    "id": "production-credentials-self-serve",
    "name": "Get production credentials yourself",
    "description": "Admins, who include the Data Access Team, record the decision on a production request on its Admin page. The requester is emailed, signs in and generates their own production credentials, with the client secret shown once.",
    "default": false
  },
  {
    "id": "application-page-tabs",
    "name": "Application page in tabs",
    "description": "The application page splits into a Try it now tab and a Production tab, with the application's details above them and Delete below. Links about production access open the Production tab.",
    "default": true
  },
  {
    "id": "regenerate-client-secret",
    "name": "Regenerate production client secrets",
    "description": "A Regenerate link beside the production client secret, when 'Get production credentials yourself' is on, makes a new production secret, which is shown once; the old one stops working straight away. Regenerating the Try it now secret is no longer behind this switch: the real service has had it since 2 December 2026 (AMP-1404).",
    "default": false
  },
  {
    "id": "inactive-applications",
    "name": "Inactive applications",
    "description": "Each application shows its last API call. One that makes no successful API call for 90 days is warned, by email and with a banner on its page and the applications list, and deleted 30 days later unless it is used again. Admins see the last API call and any deletion date too. A 'Prototype only' panel on the application page changes its activity. From the design 'Inactive applications: detection, warning and removal'; nothing is decided.",
    "default": false
  }
]
