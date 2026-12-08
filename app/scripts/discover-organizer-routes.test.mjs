import { test } from 'node:test'
import assert from 'node:assert/strict'
import { publicLinks, publicArchive, lumaCalendarId } from './discover-organizer-routes.mjs'
test('only public publishing links and safe registration form routes',()=>{
  assert.deepEqual(publicLinks('<a href="/cultural-clubs/vsa">VSA</a><a href="https://linktr.ee/scuvsa?utm_source=abc">Club</a><a href="https://docs.google.com/forms/d/x/edit">Private</a><a href="https://evil.example/">No</a>', 'https://www.mccscu.com/'),['https://linktr.ee/scuvsa','https://www.mccscu.com/cultural-clubs/vsa'])
})
test('newsletter archive is a public platform route, not a subscription or API key',()=>{
  assert.equal(publicArchive('https://gmail.us20.list-manage.com/subscribe?u=6857dba4fb10cb90649f7199e&id=aefe098bcf'),'https://gmail.us20.campaign-archive.com/home/?u=6857dba4fb10cb90649f7199e&id=aefe098bcf')
  assert.equal(publicArchive('https://evil.example/subscribe?u=x&id=y'),null)
})
test('calendar ID must be attached to the intended public slug',()=>{
  const html='<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{calendar:{slug:'scugmc',api_id:'cal-example'},other:{slug:'another',api_id:'cal-other'}}})+'</script>'
  assert.equal(lumaCalendarId(html,'scugmc'),'cal-example')
  assert.equal(lumaCalendarId(html,'missing'),null)
})
