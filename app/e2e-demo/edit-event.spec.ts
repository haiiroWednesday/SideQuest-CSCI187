import { expect, test } from '@playwright/test'
import { open, pickDate, pickTime } from './helpers'

// Edit your own event (Nov 29). The browser that posts an event gets its edit key; only that browser
// sees "Edit your event" on the ticket, and the form saves changes to the same event.
for (const width of [390, 1280]) {
  test(`post, then edit the event from its ticket (${width}px)`, async ({ page }, info) => {
    await open(page, 'post', width)
    await page.addStyleTag({ content: '[class*=toast]{visibility:visible!important}' })
    const main = page.locator('main')
    await main.getByLabel('Event name').fill('Moonlight Sketch Walk')
    await main.getByLabel('Host name').fill('Art Club')
    await main.getByLabel('Description').fill('Bring a sketchbook and a warm layer.')
    await main.getByLabel('Location').fill('Mission Gardens')
    await pickDate(page, 'Date', '2026-11-25', main)
    await pickTime(page, 'Start', '19:00', main)
    await pickTime(page, 'End', '20:30', main)
    await page.getByRole('button', { name: /Post event/ }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Your event is posted.' })).toBeVisible()

    // The ticket that opened is yours: it offers editing.
    const edit = page.getByRole('link', { name: 'Edit or delete your event' })
    await expect(edit).toBeVisible()
    await page.screenshot({ path: info.outputPath(`ticket-${width}.png`) })
    await edit.click()
    await expect(page.getByRole('heading', { name: 'Edit your event', level: 1 })).toBeVisible()
    await expect(page.getByLabel('Event name')).toHaveValue('Moonlight Sketch Walk')
    await expect(page.getByLabel('Location')).toHaveValue('Mission Gardens')
    await page.screenshot({ path: info.outputPath(`edit-${width}.png`), fullPage: true })

    await page.getByLabel('Event name').fill('Moonlight Sketch Walk (moved)')
    await page.getByLabel('Location').fill('Benson Center')
    await page.getByRole('button', { name: 'Save changes' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Changes saved.' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Moonlight Sketch Walk (moved)' }).first()).toBeInViewport()
    await expect(page.getByRole('link', { name: 'Benson Center' }).first()).toBeVisible()
    // The same event changed: no second copy, and the old name is gone.
    await expect(page.getByRole('heading', { name: 'Moonlight Sketch Walk', exact: true })).toHaveCount(0)
    await page.screenshot({ path: info.outputPath(`saved-${width}.png`) })
  })
}

test('a sample event (not posted here) has no edit link, and its edit page says why', async ({ page }) => {
  await open(page, 'discover', 1280)
  const stub = page.locator('[data-flip-id] .sq-stub').first()
  const id = await stub.evaluate(el => el.closest('[data-flip-id]')!.getAttribute('data-flip-id'))
  await stub.click()
  await expect(page.locator('.sq-sticker-card').first()).toBeVisible()
  await expect(page.getByRole('link', { name: /Edit (or delete )?your event/ })).toHaveCount(0)
  await page.goto(`/demo.html#edit/${id}`)
  await expect(page.getByText('This event can only be edited from the browser that posted it.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0)
})

test('a broken edit link says the event is not in the list', async ({ page }) => {
  await open(page, 'discover', 390)
  await page.goto('/demo.html#edit/not-an-event')
  await expect(page.getByText("This event isn't in the list anymore. It may have already ended.")).toBeVisible()
})

test('a first-time host who posts sees the event, not the busy-time question over it', async ({ page }) => {
  // 'setup' leaves the first-run question unanswered.
  await open(page, 'setup', 390)
  await page.goto('/demo.html#post')
  const main = page.locator('main')
  await main.getByLabel('Event name').fill('Moonlight Sketch Walk')
  await main.getByLabel('Host name').fill('Art Club')
  await main.getByLabel('Description').fill('Bring a sketchbook and a warm layer.')
  await main.getByLabel('Location').fill('Mission Gardens')
  await page.getByRole('button', { name: /Post event/ }).click()
  await expect(page.locator('.sq-sticker-card').getByRole('heading', { name: 'Moonlight Sketch Walk' })).toBeVisible()
  await page.clock.runFor(2000)
  await expect(page.getByRole('heading', { name: 'When are you busy?' })).toHaveCount(0)
})

// Delete your own event (Nov 30). Asks once by name; Keep it changes nothing; Delete removes it everywhere.
for (const width of [390, 1280]) {
  test(`post, then delete the event from its edit page (${width}px)`, async ({ page }, info) => {
    await open(page, 'post', width)
    await page.addStyleTag({ content: '[class*=toast]{visibility:visible!important}' })
    const main = page.locator('main')
    await main.getByLabel('Event name').fill('Moonlight Sketch Walk')
    await main.getByLabel('Host name').fill('Art Club')
    await main.getByLabel('Description').fill('Bring a sketchbook and a warm layer.')
    await main.getByLabel('Location').fill('Mission Gardens')
    await pickDate(page, 'Date', '2026-11-25', main)
    await pickTime(page, 'Start', '19:00', main)
    await pickTime(page, 'End', '20:30', main)
    await page.getByRole('button', { name: /Post event/ }).click()
    await page.getByRole('link', { name: /Edit (or delete )?your event/ }).click()
    await expect(page.getByRole('heading', { name: 'Edit your event', level: 1 })).toBeVisible()

    await page.getByRole('button', { name: 'Delete this event' }).click()
    const confirm = page.getByRole('group', { name: 'Delete Moonlight Sketch Walk?', exact: true })
    await expect(confirm).toBeVisible()
    await expect(confirm.getByRole('button', { name: 'Delete event' })).toBeFocused()
    // M1: while asking, Save is gone so only one choice is on screen.
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeHidden()
    await page.screenshot({ path: info.outputPath(`delete-ask-${width}.png`), fullPage: true })
    await confirm.getByRole('button', { name: 'Keep it' }).click()
    await expect(confirm).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Delete this event' })).toBeFocused()
    await expect(page.getByLabel('Event name')).toHaveValue('Moonlight Sketch Walk')

    await page.getByRole('button', { name: 'Delete this event' }).click()
    await page.getByRole('button', { name: 'Delete event' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Deleted “Moonlight Sketch Walk”.' })).toBeVisible()
    await expect(page).toHaveURL(/#discover$/)
    await expect(page.getByRole('heading', { name: 'Moonlight Sketch Walk', exact: true })).toHaveCount(0)
    await page.screenshot({ path: info.outputPath(`deleted-${width}.png`) })
  })
}

test('a sample event has no delete button even on its edit page', async ({ page }) => {
  await open(page, 'discover', 390)
  const id = await page.locator('[data-flip-id]').first().getAttribute('data-flip-id')
  await page.goto(`/demo.html#edit/${id}`)
  await expect(page.getByRole('button', { name: 'Delete this event' })).toHaveCount(0)
})
