import { applications, answers, productionRequests, user, DUMMY_USER } from './store.js?v=015f8ccae9'
import { features } from './features.js?v=015f8ccae9'
import { CALL_VOLUMES, DATA_COMBINED, DATA_RECIPIENTS, ORGANISATION_TYPES, OWN_TEAM_ONLY, answerRows, label, useRows } from './triage.js?v=015f8ccae9'
import { FEATURE, answeredApis, coverage, latestRequest, requestApis, shownApis, statusTag, uncovered } from './request-apis.js?v=015f8ccae9'
import { confirmationEmail, marketplaceEmail, reviewEmail } from './request-emails.js?v=015f8ccae9'
import { emailDetails } from './inactive-applications.js?v=015f8ccae9'

// Stands in for ProductionCredentialsController in web-api-marketplace: the same questions,
// checks and messages, with the session and the backend replaced by browser storage.

const JOURNEY = 'production-credentials'
const MAX_LENGTH = 2000

const STATUS_TEXT = {
  SUBMITTED: 'Submitted',
  IN_REVIEW: 'In review',
  MORE_INFORMATION_NEEDED: 'More information needed',
  APPROVED: 'Approved',
  DECLINED: 'Declined'
}

// The questions about how the data will be used: asked once for the whole request, or for each API
// when that feature is on. The others are always asked once.
const USE_FIELDS = {
  text: ['go-live-day', 'go-live-month', 'go-live-year', 'data-request', 'data-recipients-explanation', 'data-combined-description'],
  radio: ['call-volume', 'data-combined'],
  checkbox: ['data-recipients']
}
const REQUEST_FIELDS = { text: ['organisation'], radio: ['organisation-type'], checkbox: [] }

function page () {
  const path = window.location.pathname.replace(/index\.html$/, '')
  const match = path.match(/account\/production-credentials\/(.*)$/)
  return match ? match[1].replace(/\/$/, '') : null
}

function query (name) {
  return new URLSearchParams(window.location.search).get(name)
}

function escapeHtml (value) {
  const div = document.createElement('div')
  div.textContent = value
  return div.innerHTML
}

function formatDate (iso) {
  const parsed = new Date(iso)
  return Number.isNaN(parsed.getTime())
    ? iso
    : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(parsed)
}

function apiCount (application) {
  return `${application.apis.length} ${application.apis.length === 1 ? 'API' : 'APIs'}`
}

function goLiveDate (values) {
  const [day, month, year] = ['go-live-day', 'go-live-month', 'go-live-year'].map(name => Number(values[name]))
  if (!values['go-live-day'] || !Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year) || year < 1000) {
    return undefined
  }
  const date = new Date(Date.UTC(year, month - 1, day))
  // Rejects 31 February and the like, which Date would otherwise roll into March.
  return date.getUTCDate() === day && date.getUTCMonth() === month - 1 ? date : undefined
}

function validate (values) {
  return perApi() ? validateRequest(values) : [...validateRequest(values), ...validateUse(values)]
}

function validateRequest (values) {
  const errors = []
  const chosen = applications.find(values.application)
  if (!chosen) {
    errors.push({ name: 'application', text: 'Select the application you need production credentials for' })
  } else if (perApi()) {
    const open = uncovered(chosen).map(api => api.value)
    const picked = values['production-apis'] || []
    if (!open.length) {
      errors.push({ name: 'application', text: `Every API in ${chosen.name} is already in a production access request` })
    } else if (!picked.length || !picked.every(value => open.includes(value))) {
      errors.push({ name: 'production-apis', text: 'Select the APIs you need production access to' })
    }
  } else if (productionRequests.forApplication(chosen.id)) {
    errors.push({ name: 'application', text: `${chosen.name} already has a production access request` })
  }
  if (!ORGANISATION_TYPES.some(type => type.value === values['organisation-type'])) {
    errors.push({ name: 'organisation-type', text: 'Select your organisation' })
  }
  if (!values.organisation) {
    errors.push({ name: 'organisation', text: 'Enter your team name (and organisation if external to HMCTS)' })
  }
  return errors
}

function validateUse (values) {
  const errors = []
  const goLive = goLiveDate(values)
  if (!goLive) {
    errors.push({ name: 'go-live-day', text: 'Enter a real go-live date, for example 27 3 2027' })
  } else if (goLive.getTime() <= Date.now()) {
    errors.push({ name: 'go-live-day', text: 'The go-live date must be in the future' })
  }
  if (!CALL_VOLUMES[values['call-volume']]) {
    errors.push({ name: 'call-volume', text: 'Select the expected call volume' })
  }
  if (!values['data-request']) {
    errors.push({ name: 'data-request', text: 'Explain why you need access and how you will use the data' })
  } else if (values['data-request'].length > MAX_LENGTH) {
    errors.push({ name: 'data-request', text: `Your description must be ${MAX_LENGTH} characters or fewer` })
  }
  errors.push(...validateRecipients(values), ...validateCombined(values))
  return errors
}

function validateRecipients (values) {
  const chosen = Array.isArray(values['data-recipients']) ? values['data-recipients'] : []
  const explanation = values['data-recipients-explanation'] || ''
  if (!chosen.length || !chosen.every(value => DATA_RECIPIENTS.some(option => option.value === value))) {
    return [{ name: 'data-recipients', text: 'Select who will have access to, or receive, the data' }]
  }
  if (chosen.some(value => value !== OWN_TEAM_ONLY) && !explanation) {
    return [{ name: 'data-recipients-explanation', text: 'Briefly explain who will receive the data and why' }]
  }
  if (explanation.length > MAX_LENGTH) {
    return [{ name: 'data-recipients-explanation', text: `Your explanation must be ${MAX_LENGTH} characters or fewer` }]
  }
  return []
}

function validateCombined (values) {
  const chosen = values['data-combined'] || ''
  const description = values['data-combined-description'] || ''
  if (!DATA_COMBINED.some(option => option.value === chosen)) {
    return [{ name: 'data-combined', text: 'Select whether you will combine or link the API data with other data' }]
  }
  if (chosen !== 'no' && !description) {
    return [{ name: 'data-combined-description', text: 'Briefly describe the other data and what the combined data will be used for' }]
  }
  if (description.length > MAX_LENGTH) {
    return [{ name: 'data-combined-description', text: `Your description must be ${MAX_LENGTH} characters or fewer` }]
  }
  return []
}

// The real service's data-recipients and data-combined bundles: each follow-up box shows only once
// an answer needs it. Without JavaScript the real service always shows them.
function showFollowUpsWhenNeeded (form) {
  const pairs = [
    ['data-recipients-explanation-group', 'input[name="data-recipients"]', box => box.dataset.explanationNotNeeded !== 'true'],
    ['data-combined-description-group', 'input[name="data-combined"]', option => option.value !== 'no']
  ]
  pairs.forEach(([groupId, selector, needs]) => {
    const group = document.getElementById(groupId)
    const inputs = Array.from(form.querySelectorAll(selector))
    if (!group) return
    const update = () => { group.hidden = !inputs.some(input => input.checked && needs(input)) }
    inputs.forEach(input => input.addEventListener('change', update))
    update()
  })
}

function errorSummaryHtml (errors) {
  const items = errors.map(error => `<li><a href="#${error.name}">${escapeHtml(error.text)}</a></li>`).join('')
  return `
    <div class="govuk-error-summary" data-module="govuk-error-summary" tabindex="-1">
      <div role="alert">
        <h2 class="govuk-error-summary__title">There is a problem</h2>
        <div class="govuk-error-summary__body">
          <ul class="govuk-list govuk-error-summary__list">${items}</ul>
        </div>
      </div>
    </div>`
}

function clearErrors (container) {
  container.querySelectorAll('.govuk-error-summary').forEach(el => el.remove())
  container.querySelectorAll('[data-prototype-error]').forEach(el => el.remove())
  container.querySelectorAll('.govuk-form-group--error').forEach(el => el.classList.remove('govuk-form-group--error'))
  container.querySelectorAll('.govuk-input--error, .govuk-textarea--error').forEach(el => {
    el.classList.remove('govuk-input--error', 'govuk-textarea--error')
  })
  document.title = document.title.replace(/^Error: /, '')
}

// The markup the GOV.UK macros render when given an errorMessage, added after the page has loaded.
function showErrors (form, errors) {
  const column = form.parentElement
  clearErrors(column)
  if (!errors.length) return

  column.querySelector('h1').insertAdjacentHTML('beforebegin', errorSummaryHtml(errors))
  document.title = 'Error: ' + document.title

  errors.forEach(error => {
    const choice = form.querySelector(`input[name="${error.name}"]`)
    const field = error.name === 'application'
      ? form.querySelector('.govuk-radios')
      : error.name === 'go-live-day'
        ? form.querySelector('.govuk-date-input')
        : choice && (choice.type === 'radio' || choice.type === 'checkbox')
          ? choice.closest('.govuk-radios, .govuk-checkboxes')
          : document.getElementById(error.name)
    if (!field) return
    const group = field.closest('.govuk-form-group')
    group.classList.add('govuk-form-group--error')
    field.insertAdjacentHTML('beforebegin',
      `<p class="govuk-error-message" data-prototype-error><span class="govuk-visually-hidden">Error:</span> ${escapeHtml(error.text)}</p>`)
    if (error.name === 'go-live-day') {
      group.querySelectorAll('.govuk-date-input__input').forEach(input => input.classList.add('govuk-input--error'))
    } else if (field.tagName === 'TEXTAREA') {
      field.classList.add('govuk-textarea--error')
    } else if (field.tagName === 'INPUT') {
      field.classList.add('govuk-input--error')
    }
  })

  column.querySelector('.govuk-error-summary').focus()
}

function radiosHtml (choices, selected) {
  return choices.map((application, index) => {
    const id = index === 0 ? 'application' : `application-${index + 1}`
    return `
      <div class="govuk-radios__item">
        <input class="govuk-radios__input" id="${id}" name="application" type="radio" value="${application.id}"
          aria-describedby="${id}-item-hint"${application.id === selected ? ' checked' : ''}>
        <label class="govuk-label govuk-radios__label" for="${id}">${escapeHtml(application.name)}</label>
        <div id="${id}-item-hint" class="govuk-hint govuk-radios__hint">${apiCount(application)}</div>
      </div>`
  }).join('')
}

function perApi () {
  return features.isOn(FEATURE)
}

// The chosen application's APIs: those not yet in a request as checkboxes, the rest listed under
// them with where they stand.
function renderApiChoices (form, application, picked) {
  const list = document.getElementById('production-apis-list')
  const requested = document.getElementById('production-apis-requested')
  if (!list || !requested) return
  if (!application) {
    list.innerHTML = '<p class="govuk-body">Choose an application first.</p>'
    requested.innerHTML = ''
    return
  }
  const entries = coverage(application)
  const open = entries.filter(entry => !entry.request)
  list.innerHTML = open.length
    ? open.map((entry, index) => {
      const id = index === 0 ? 'production-apis' : `production-apis-${index + 1}`
      return `
        <div class="govuk-checkboxes__item">
          <input class="govuk-checkboxes__input" id="${id}" name="production-apis" type="checkbox" value="${entry.api.value}"${picked.includes(entry.api.value) ? ' checked' : ''}>
          <label class="govuk-label govuk-checkboxes__label" for="${id}">${escapeHtml(entry.api.text)}</label>
        </div>`
    }).join('')
    : `<p class="govuk-body">Every API in ${escapeHtml(application.name)} is already in a production access request.</p>`
  const done = entries.filter(entry => entry.request)
  requested.innerHTML = done.length
    ? `<p class="govuk-body govuk-!-margin-top-4 govuk-!-margin-bottom-1">Already in a request:</p>
       <ul class="govuk-list govuk-list--bullet">${done.map(entry =>
        `<li>${escapeHtml(entry.api.text)}: ${escapeHtml(STATUS_TEXT[entry.status] || entry.status)}, in
          <a class="govuk-link" href="view/?reference=${entry.request.reference}">${entry.request.reference}</a></li>`).join('')}</ul>`
    : ''
}

// Puts answers into a form's fields.
function fillFields (form, fields, values) {
  fields.radio.forEach(name => {
    form.querySelectorAll(`input[name="${name}"]`).forEach(radio => { radio.checked = radio.value === values[name] })
  })
  fields.checkbox.forEach(name => {
    form.querySelectorAll(`input[name="${name}"]`).forEach(box => { box.checked = (values[name] || []).includes(box.value) })
  })
  fields.text.forEach(name => {
    const field = document.getElementById(name)
    if (!field) return
    field.value = values[name] || ''
    field.dispatchEvent(new Event('input'))
  })
}

function readFields (form, fields) {
  const values = {}
  fields.radio.forEach(name => { values[name] = (form.querySelector(`input[name="${name}"]:checked`) || {}).value || '' })
  fields.checkbox.forEach(name => { values[name] = Array.from(form.querySelectorAll(`input[name="${name}"]:checked`)).map(box => box.value) })
  fields.text.forEach(name => { values[name] = (document.getElementById(name).value || '').trim() })
  return values
}

// Starts a further request for an application from who asked for its last one. Only empty answers
// are filled in. The answers about each API are not, as this request is for different APIs.
function prefillFrom (form, request) {
  const notice = document.getElementById('production-prefilled')
  if (notice) notice.innerHTML = ''
  if (!request) return
  const field = document.getElementById('organisation')
  if (!field.value) field.value = request.organisation || ''
  const radio = form.querySelector(`input[name="organisation-type"][value="${request.organisationType}"]`)
  if (radio && !form.querySelector('input[name="organisation-type"]:checked')) radio.checked = true
  if (notice) {
    notice.innerHTML = `
      <div class="govuk-inset-text" id="prefilled-from">
        We have filled in your organisation and team name from request ${escapeHtml(request.reference)}. Check they are still right.
      </div>`
  }
}

// The application and the APIs ticked on its Production tab, if the form was started from there:
// from the address, or from a saved draft that was. Only APIs not yet in a request count.
function fixedApis (saved) {
  const fromAddress = query('apis')
  if (!fromAddress && !saved.fixedApis) return null
  // A draft started from one application's Production tab does not carry over to another.
  if (!fromAddress && query('application') && query('application') !== answers.get(JOURNEY).application) return null
  const application = applications.find(saved.application)
  if (!application) return null
  const wanted = fromAddress ? fromAddress.split(',') : (saved['production-apis'] || [])
  const apis = uncovered(application).filter(api => wanted.includes(api.value))
  return apis.length ? { application, apis } : null
}

// Instead of asking which application and which APIs, shows them. The choice is still made by the
// hidden radio and checkboxes, so the form is checked as before.
function showFixedApis (form, fixed) {
  const { application, apis } = fixed
  const radio = form.querySelector(`input[name="application"][value="${application.id}"]`)
  if (radio) radio.checked = true
  const radios = form.querySelector('.govuk-radios')
  if (radios) radios.closest('.govuk-form-group').hidden = true
  const group = document.getElementById('production-apis-group')
  if (group) group.hidden = true
  form.insertAdjacentHTML('afterbegin', `
    <h2 class="govuk-heading-m">What you are asking for</h2>
    <dl class="govuk-summary-list" id="production-fixed-apis">
      ${summaryRowsHtml([
        { key: 'Application', value: application.name },
        { key: 'APIs', html: apiListHtml(apis) }
      ])}
    </dl>
    <p class="govuk-body"><a class="govuk-link" href="../applications/detail/?id=${encodeURIComponent(application.id)}#production" id="change-fixed-apis">Change the APIs on the application page</a></p>`)
  prefillFrom(form, latestRequest(application.id))
}

function renderForm () {
  const form = document.getElementById('production-form')
  const none = document.getElementById('no-applications')
  if (!form || !none) return

  // Only applications without a production request are offered: the backend allows one each.
  // With requests for each API, any application with an API not yet in a request.
  const choices = applications.all().filter(application => perApi()
    ? uncovered(application).length > 0
    : !productionRequests.forApplication(application.id))
  none.hidden = choices.length > 0
  form.hidden = choices.length === 0
  if (!choices.length) return

  const saved = { ...answers.get(JOURNEY), ...(query('application') ? { application: query('application') } : {}) }
  // With requests for each API, APIs ticked on the application's Production tab come in the address,
  // and are then shown, not asked for again. A saved draft that started that way keeps them.
  const fixed = perApi() ? fixedApis(saved) : null
  form.querySelector('.govuk-radios').innerHTML = radiosHtml(choices, saved.application)

  fillFields(form, REQUEST_FIELDS, saved)
  fillFields(form, USE_FIELDS, saved)
  showFollowUpsWhenNeeded(form)

  if (fixed) {
    showFixedApis(form, fixed)
  } else if (perApi()) {
    const hint = document.getElementById('application-hint')
    if (hint) hint.textContent = 'You then choose which of its APIs you need production access to.'
    const update = isChange => {
      const application = applications.find((form.querySelector('input[name="application"]:checked') || {}).value)
      const keep = !isChange && application && saved.application === application.id
      renderApiChoices(form, application, keep ? (saved['production-apis'] || []) : [])
      // A saved draft for this application keeps its own answers.
      if (application && !(keep && answers.get(JOURNEY).application)) prefillFrom(form, latestRequest(application.id))
    }
    form.querySelectorAll('input[name="application"]').forEach(radio => radio.addEventListener('change', () => update(true)))
    update(false)
  }

  form.addEventListener('submit', event => {
    event.preventDefault()
    const checked = name => (form.querySelector(`input[name="${name}"]:checked`) || {}).value || ''
    const values = { application: checked('application') }
    if (perApi()) values['production-apis'] = Array.from(form.querySelectorAll('input[name="production-apis"]:checked')).map(box => box.value)
    if (fixed) {
      values.application = fixed.application.id
      values['production-apis'] = fixed.apis.map(api => api.value)
    }
    values.fixedApis = !!fixed
    Object.assign(values, readFields(form, REQUEST_FIELDS))
    if (!perApi()) Object.assign(values, readFields(form, USE_FIELDS))

    const errors = validate(values)
    showErrors(form, errors)
    if (errors.length) return

    // Answers for each API belong to the application they were given for.
    if (perApi() && answers.get(JOURNEY).application !== values.application) values.apiAnswers = {}
    answers.set(JOURNEY, values)
    window.location.href = nextPage(answers.get(JOURNEY), '')
  })
}

function chosenApis (draft) {
  const application = applications.find(draft.application)
  return application.apis.filter(api => (draft['production-apis'] || []).includes(api.value))
}

function apiAnswers (draft, api) {
  return (draft.apiAnswers || {})[api.value] || null
}

function isAnswered (draft, api) {
  const given = apiAnswers(draft, api)
  return !!given && !validateUse(given).length
}

// Where the journey goes next: the first API still to answer for, then check answers. So changing
// one page goes straight back to check answers, and adding an API asks about that one only.
function nextPage (draft, up) {
  const unanswered = perApi() ? chosenApis(draft).findIndex(api => !isAnswered(draft, api)) : -1
  return unanswered === -1 ? `${up}check-answers/` : `${up}api/?api=${unanswered + 1}`
}

// Phase 2, production requests for each API: the questions about how the data will be used, for one
// API at a time.
function renderApi () {
  const form = document.getElementById('production-api-form')
  if (!form || !perApi()) return
  const draft = answers.get(JOURNEY)
  if (validate(draft).length) {
    window.location.replace('../')
    return
  }
  const apis = chosenApis(draft)
  const index = Math.min(Math.max(parseInt(query('api'), 10) || 1, 1), apis.length)
  const api = apis[index - 1]

  document.title = `${api.text}: request production credentials - HMCTS API Marketplace - GOV.UK`
  document.getElementById('api-progress').textContent = `Request production credentials: API ${index} of ${apis.length}`
  document.getElementById('api-name').textContent = api.text
  document.getElementById('api-intro').hidden = apis.length === 1

  const given = apiAnswers(draft, api)
  if (given) fillFields(form, USE_FIELDS, given)
  showFollowUpsWhenNeeded(form)
  if (!given) offerReuse(form, api, apis.filter(other => other !== api && isAnswered(draft, other)).map(other => ({ api: other, given: apiAnswers(draft, other) })))

  form.addEventListener('submit', event => {
    event.preventDefault()
    const values = readFields(form, USE_FIELDS)
    const errors = validateUse(values)
    showErrors(form, errors)
    if (errors.length) return
    answers.set(JOURNEY, { apiAnswers: { ...draft.apiAnswers, [api.value]: values } })
    window.location.href = nextPage(answers.get(JOURNEY), '../')
  })
}

// Fills in the answers already given for another API, except why access is needed: the Data Access
// Team need a reason for each API. With more than one to copy from, the last one answered in order.
function offerReuse (form, api, answered) {
  const container = document.getElementById('api-reuse')
  if (!answered.length) return
  const from = answered[answered.length - 1]
  container.innerHTML = `
    <button type="button" class="govuk-button govuk-button--secondary" data-module="govuk-button" id="reuse-answers">Use the same answers as ${escapeHtml(from.api.text)}</button>`
  document.getElementById('reuse-answers').addEventListener('click', () => {
    const reason = document.getElementById('data-request').value
    fillFields(form, USE_FIELDS, { ...from.given, 'data-request': reason })
    form.querySelectorAll('input[name="data-recipients"], input[name="data-combined"]').forEach(input => input.dispatchEvent(new Event('change')))
    clearErrors(form.parentElement)
    container.innerHTML = `
      <div class="govuk-inset-text" id="reused-from" tabindex="-1">
        We have filled in your answers for ${escapeHtml(from.api.text)}. Check they are right for ${escapeHtml(api.text)}, and tell us why you need access to it.
      </div>`
    document.getElementById('reused-from').focus()
  })
}

// APIs one to a line. A single API needs no list.
function apiListHtml (apis) {
  return apis.length === 1
    ? escapeHtml(apis[0].text)
    : `<ul class="govuk-list govuk-!-margin-bottom-0">${apis.map(api => `<li>${escapeHtml(api.text)}</li>`).join('')}</ul>`
}

function summaryRowsHtml (rows, changeHref, about) {
  return rows.map(row => `
    <div class="govuk-summary-list__row${changeHref && row.change === false ? ' govuk-summary-list__row--no-actions' : ''}">
      <dt class="govuk-summary-list__key">${escapeHtml(row.key)}</dt>
      <dd class="govuk-summary-list__value">${row.html || escapeHtml(row.value)}</dd>
      ${changeHref && row.change !== false ? `<dd class="govuk-summary-list__actions"><a class="govuk-link" href="${changeHref}">Change<span class="govuk-visually-hidden"> ${escapeHtml(row.key.toLowerCase())}${about ? ` for ${escapeHtml(about)}` : ''}</span></a></dd>` : ''}
    </div>`).join('')
}

// The answers about using the data, as the real service sends them to the backend. The two
// explanations are left out when they are empty, or not needed.
function submission (given) {
  return {
    goLiveDate: goLiveDate(given).toISOString().slice(0, 10),
    callVolume: given['call-volume'],
    dataRequest: given['data-request'],
    dataRecipients: given['data-recipients'] || [],
    dataCombined: given['data-combined'],
    ...(given['data-recipients-explanation'] && given['data-recipients'].some(value => value !== OWN_TEAM_ONLY) ? { dataRecipientsExplanation: given['data-recipients-explanation'] } : {}),
    ...(given['data-combined-description'] && given['data-combined'] !== 'no' ? { dataCombinedDescription: given['data-combined-description'] } : {})
  }
}

function renderCheckAnswers () {
  const draft = answers.get(JOURNEY)
  const application = applications.find(draft.application)
  if (!application || validate(draft).length) {
    window.location.href = '../'
    return
  }
  const next = nextPage(draft, '../')
  if (next !== '../check-answers/') {
    window.location.replace(next)
    return
  }

  // With requests for each API, only the APIs chosen; otherwise all of the application's.
  const requested = perApi() ? chosenApis(draft) : application.apis
  const list = document.getElementById('production-answers')
  if (list) {
    list.innerHTML = summaryRowsHtml([
      { key: 'Application', value: application.name, change: !draft.fixedApis },
      { key: 'APIs', value: 'None', html: requested.length ? apiListHtml(requested) : '', change: !draft.fixedApis },
      { key: 'Organisation', value: label(ORGANISATION_TYPES, draft['organisation-type']) },
      { key: 'Team name (and organisation if external to HMCTS?)', value: draft.organisation },
      ...(perApi() ? [] : useRows(submission(draft), formatDate))
    ], '../')
    if (perApi()) {
      list.insertAdjacentHTML('beforebegin', '<h2 class="govuk-heading-m">About your request</h2>')
      list.insertAdjacentHTML('afterend', requested.map((api, index) => `
        <h2 class="govuk-heading-m">${escapeHtml(api.text)}</h2>
        <dl class="govuk-summary-list" data-api-answers="${escapeHtml(api.value)}">
          ${summaryRowsHtml(useRows(submission(apiAnswers(draft, api)), formatDate), `../api/?api=${index + 1}`, api.text)}
        </dl>`).join(''))
    }
  }

  const form = document.querySelector('form')
  form.addEventListener('submit', event => {
    event.preventDefault()
    const request = productionRequests.create({
      applicationId: application.id,
      applicationName: application.name,
      apis: requested.map(api => api.text),
      organisationType: draft['organisation-type'],
      organisation: draft.organisation,
      ...(perApi()
        ? { apiItems: requested.map(api => ({ value: api.value, text: api.text, status: 'SUBMITTED', answers: submission(apiAnswers(draft, api)) })) }
        : submission(draft))
    })
    if (!request) {
      // What the real service shows when the backend refuses a second request for an application.
      const column = form.parentElement
      clearErrors(column)
      const text = perApi()
        ? 'One of these APIs is already in a production access request.'
        : `${application.name} already has a production access request.`
      column.querySelector('h1').insertAdjacentHTML('beforebegin',
        errorSummaryHtml([{ name: 'production-submit', text }]))
      column.querySelector('.govuk-error-summary').focus()
      return
    }
    answers.clear(JOURNEY)
    window.location.href = `../confirmation/?reference=${request.reference}`
  })
}

function requireRequest () {
  const request = productionRequests.find(query('reference'))
  if (!request) window.location.href = '../../'
  return request
}

function renderConfirmation () {
  const request = requireRequest()
  if (!request) return
  document.getElementById('confirmation-reference').textContent = request.reference
  document.getElementById('view-request').setAttribute('href', `../view/?reference=${request.reference}`)
  const emails = document.getElementById('request-emails')
  if (emails && perApi() && answeredApis(request).length) {
    const requester = user.current() || DUMMY_USER
    const reference = encodeURIComponent(request.reference)
    const adminLink = features.isOn('production-credentials-self-serve')
      ? `../../../admin/production-requests/detail/?reference=${reference}`
      : null
    emails.insertAdjacentHTML('beforeend', [
      [confirmationEmail(request, requester, `../view/?reference=${reference}`), 'See the email to the requester', 'confirmation-email'],
      [reviewEmail(request, requester, formatDate, adminLink), 'See the email to the Data Access Team', 'review-email'],
      [marketplaceEmail(request, requester, formatDate), 'See the email to the API Marketplace team', 'marketplace-email']
    ].map(([email, summary, id]) => `<div class="govuk-!-margin-bottom-4">${emailDetails(email, summary, id)}</div>`).join(''))
  }
}

function renderView () {
  const request = requireRequest()
  if (!request) return
  document.title = `Production credentials request ${request.reference} - HMCTS API Marketplace - GOV.UK`
  document.getElementById('request-reference').textContent = request.reference
  document.getElementById('request-status').textContent = STATUS_TEXT[request.status] || request.status
  document.getElementById('request-submitted').textContent = formatDate(request.submittedAt)
  const apiList = document.getElementById('request-apis')
  if (apiList && perApi()) {
    const apis = shownApis(request, applications.find(request.applicationId))
    // Each API has its own status, so the request needs one only when it has no APIs to list.
    document.getElementById('request-status-line').hidden = apis.length > 0
    apiList.innerHTML = apis.map(api => `
      <div class="govuk-summary-list__row">
        <dt class="govuk-summary-list__key">${escapeHtml(api.text)}</dt>
        <dd class="govuk-summary-list__value">${statusTag(api.status)}</dd>
      </div>`).join('')
  }
  const answersList = document.getElementById('request-answers')
  answersList.innerHTML = summaryRowsHtml(answerRows(request, formatDate))
  // Answers given for each API stay grouped by API, even if the feature is switched off later.
  answersList.insertAdjacentHTML('afterend', answeredApis(request).map(api => `
    <h3 class="govuk-heading-s">${escapeHtml(api.text)}</h3>
    <dl class="govuk-summary-list" data-api-answers="${escapeHtml(api.value)}">${summaryRowsHtml(useRows(api.answers, formatDate))}</dl>`).join(''))
}

// The Status column in My requests. With requests for each API, it lists the request's APIs with
// each one's status, like the request's own page.
function myRequestStatus (request) {
  const apis = perApi() ? shownApis(request, applications.find(request.applicationId)) : []
  if (!apis.length) return escapeHtml(STATUS_TEXT[request.status] || request.status)
  return `<ul class="govuk-list govuk-list--spaced govuk-!-margin-bottom-0">${apis.map(api =>
    `<li>${escapeHtml(api.text)}<br>${statusTag(api.status)}</li>`).join('')}</ul>`
}

// My requests on the account page, which the real service renders from the backend.
function renderMyRequests () {
  const empty = document.getElementById('requests-empty')
  if (!empty) return
  const all = productionRequests.all()
  if (!all.length) return

  const rows = all.map(request => `
    <tr class="govuk-table__row">
      <td class="govuk-table__cell"><a class="govuk-link apim-reference" href="production-credentials/view/?reference=${request.reference}">${request.reference}</a></td>
      <td class="govuk-table__cell">Production credentials</td>
      <td class="govuk-table__cell">${formatDate(request.submittedAt)}</td>
      <td class="govuk-table__cell">${myRequestStatus(request)}</td>
    </tr>`).join('')

  empty.insertAdjacentHTML('afterend', `
    <table class="govuk-table">
      <caption class="govuk-table__caption govuk-visually-hidden">Requests you have submitted</caption>
      <thead class="govuk-table__head">
        <tr class="govuk-table__row">
          <th scope="col" class="govuk-table__header">Reference</th>
          <th scope="col" class="govuk-table__header">Type</th>
          <th scope="col" class="govuk-table__header">Submitted</th>
          <th scope="col" class="govuk-table__header">Status</th>
        </tr>
      </thead>
      <tbody class="govuk-table__body">${rows}</tbody>
    </table>`)
  empty.remove()
}

// The application page's Going live link preselects that application, as in the real service.
function linkGoingLive () {
  const link = document.getElementById('going-live')
  const id = query('id')
  if (link && id) link.setAttribute('href', `../../production-credentials/?application=${id}`)
}

const current = page()
if (current === '') renderForm()
if (current === 'api') renderApi()
if (current === 'check-answers') renderCheckAnswers()
if (current === 'confirmation') renderConfirmation()
if (current === 'view') renderView()
renderMyRequests()
linkGoingLive()
