import { features } from './features.js?v=7ed7f1cd73'

// Phase 2: 'application-page-tabs' splits the application page into a Try it now tab and a
// Production tab (GOV.UK tabs), with the application's details above them and Delete below.
// Runs before initAll in main.js, so the tabs start up.

const TABS = 'application-page-tabs'

function tabs (sections) {
  const wrapper = document.createElement('div')
  wrapper.className = 'govuk-tabs'
  wrapper.id = 'application-tabs'
  wrapper.setAttribute('data-module', 'govuk-tabs')
  wrapper.innerHTML = `
    <h2 class="govuk-tabs__title">Contents</h2>
    <ul class="govuk-tabs__list">${sections.map((section, i) => `
      <li class="govuk-tabs__list-item${i ? '' : ' govuk-tabs__list-item--selected'}">
        <a class="govuk-tabs__tab" href="#${section.id}">${section.dataset.sectionTitle}</a>
      </li>`).join('')}
    </ul>`
  sections[0].before(wrapper)
  sections.forEach((section, i) => {
    section.classList.add('govuk-tabs__panel')
    if (i) section.classList.add('govuk-tabs__panel--hidden')
    wrapper.append(section)
  })
}

function layout () {
  const sections = ['try-it-now', 'production'].map(id => document.getElementById(id))
  if (sections.some(section => !section)) return
  if (features.isOn(TABS)) tabs(sections)
}

layout()
