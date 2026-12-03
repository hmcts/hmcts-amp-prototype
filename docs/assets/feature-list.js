export default [
  {
    "id": "production-request-per-api",
    "name": "Production requests for each API",
    "description": "A production credentials request covers the APIs you choose, and each API gets its own outcome, because the Data Access Team review each API in an application. You can ask for more of an application's APIs later, with your earlier answers filled in. On the application page, the Production section lists the APIs in a table with each one's status and what you can do next, and its production subscription key folded under it once made.",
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
    "name": "Regenerate client secrets",
    "description": "A Regenerate link beside the client secret on the application page makes a new secret, which is shown once; the old one stops working straight away. For Try it now, and for production too when 'Get production credentials yourself' is on. The real service had this for Try it now until October 2026, when it was taken out because the backend had no way to replace a secret. Since 1 December 2026 the backend can again (AMP-1404), but no page uses it yet.",
    "default": false
  },
  {
    "id": "inactive-applications",
    "name": "Inactive applications",
    "description": "Each application shows its last API call. One that makes no successful API call for 90 days is warned, by email and with a banner on its page and the applications list, and deleted 30 days later unless it is used again. Admins see the last API call and any deletion date too. A 'Prototype only' panel on the application page changes its activity. From the design 'Inactive applications: detection, warning and removal'; nothing is decided.",
    "default": false
  }
]
