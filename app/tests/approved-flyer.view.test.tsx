// @vitest-environment jsdom
import {afterEach,expect,it} from 'vitest'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import {EventPicture} from '../src/view/EventPicture'
import {registerLivePhotos} from '../src/controller/eventPhotos'
const id='11111111-1111-4111-8111-111111111111'
afterEach(()=>{cleanup();registerLivePhotos({})})
it('opens approved flyer in app, links original post, restores focus on Escape',()=>{
 registerLivePhotos({[id]:{alt:'Workshop flyer',shape:'flyer',sourceUrl:'https://www.instagram.com/p/Fixture1/'}})
 render(<EventPicture id={id} title="Workshop" location="Benson"/>)
 const opener=screen.getByRole('button',{name:/show full screen/})
 fireEvent.click(opener)
 expect(screen.getByRole('dialog',{name:'Picture for Workshop'})).toBeTruthy()
 const link=screen.getByRole('link',{name:'Original flyer post'})
 expect(link.getAttribute('href')).toBe('https://www.instagram.com/p/Fixture1/')
 expect(link.getAttribute('rel')).toBe('noopener noreferrer')
 expect(document.activeElement).toBe(screen.getByRole('button',{name:'Close'}))
 fireEvent.keyDown(window,{key:'Escape'})
 expect(screen.queryByRole('dialog')).toBeNull()
 expect(document.activeElement).toBe(opener)
})
