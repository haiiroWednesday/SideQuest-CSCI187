// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import App from '../src/App'
import { createEventCatalog } from '../src/model/eventCatalog'
import { createInMemoryEventTable } from '../src/model/inMemoryEventTable'

beforeEach(()=>{ window.localStorage.clear(); window.location.hash='#post' })
afterEach(()=>{cleanup();window.location.hash=''})
const flow={enabled:true,busy:false,error:null,message:null,accounts:true,requestCode:vi.fn(async()=>true),verifyCode:vi.fn(async()=>true),signOut:vi.fn()}
const connection=()=>({catalog:createEventCatalog(createInMemoryEventTable()),shared:true,postingRequiresSignIn:true})
it('a direct guest post route displays sign-in instead of the event form',async()=>{
  const {container}=render(<App catalog={connection()} emailAuth={flow}/>)
  expect(await screen.findByRole('heading',{name:'Sign in'})).toBeTruthy()
  expect(screen.getByText('Sign in with your SCU email to post an event.')).toBeTruthy()
  expect(container.querySelector('.event-form')).toBeNull()
})
it('a protected post is unavailable without login and never renders the event form',async()=>{
  const {container}=render(<App catalog={connection()}/>)
  expect(await screen.findByText('Sign-in is unavailable right now. Posting requires a verified SCU account.')).toBeTruthy()
  expect(container.querySelector('.event-form')).toBeNull()
})
it('a verified session may access the post form',async()=>{
  const {container}=render(<App catalog={connection()} signedIn emailAuth={flow}/>)
  expect(await screen.findByRole('heading',{name:'Post an event'})).toBeTruthy()
  expect(container.querySelector('.event-form')).toBeTruthy()
})
