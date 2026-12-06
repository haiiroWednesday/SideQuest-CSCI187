// Published excerpts captured from official university pages on 2026-12-06.
// Historical and external-campus examples are language fixtures, not events to import.
// false means insufficient evidence for automatic classification, not proof attendance is fixed.
// These are selected excerpts, not full live-feed records. Source URLs make review reproducible.
import { describe, expect, it } from 'vitest'
import { listingAllowsDropIn } from '../src/model/listingAttendance'

const examples: readonly [name: string, excerpt: string, expected: boolean, source: string][] = [
  ["SCU Coffee and Donuts","or grab a donut and go!",true,"https://www.scu.edu/csf/events/"],
  ["SCU Forge Volunteer Hours","Drop in to help garden at the Forge. Only requirements are closed-toed shoes and enthusiasm!",true,"https://events.scu.edu/event/517355-forge-volunteer-hours"],
  ["SCU Forge Volunteer Workday Hours","Hours are a drop-in basis.",true,"https://events.scu.edu/Sustainability/event/454988-forge-volunteer-workday-hours-copy"],
  ["SCU Global Learning Advising Hours","Students do not need an appointment to attend, they may drop in as often as they need to during our scheduled hours for support.",true,"https://events.scu.edu/global-engagement/all"],
  ["SCU International Student Drop-In Advising and Travel Signature Party","for drop-in advising. No appointment required.",true,"https://events.scu.edu/global-engagement/all"],
  ["SCU International Student Peer Advisor Hours","Drop by to meet with an International Student Peer Advisor.",false,"https://events.scu.edu/global-engagement/all"],
  ["SCU Resume Refresh","Stop by our drop-in resume review for all students located in the Benson Memorial Center lobby! Register through Handshake for RESUME REFRESH",false,"https://events.scu.edu/week"],
  ["SCU Sustainability Tabling","Stop by the Center for Sustainability table in the Benson Lobby for fun ways to connect with the sustainability community on campus.",false,"https://events.scu.edu/Sustainability/all/tags/event/517127-sustainability-tabling"],
  ["SCU Cisco LIFT Program Coffee Chat","We’ll have free pastries and coffee. We look forward to meeting you! Register on Handshake here!",false,"https://events.scu.edu/event/511330-cisco-lift-program-coffee-chat"],
  ["SCU Nourish Nights","The free meal is served to any students who stop by, and the garden is open as a gathering space for Broncos",false,"https://events.scu.edu/Sustainability/event/517189-nourish-nights"],
  ["SCU Welcome Weekend Resource Fair","Stop by anytime while taking advantage of other sessions held this day.",true,"https://www.scu.edu/csi/new-students/welcome-weekend/schedule/"],
  ["SCU One Stop Open House","Stop by the SCU One Stop anytime during our Open House to get all of your financial aid and billing questions answered.",false,"https://www.scu.edu/csi/new-students/welcome-weekend/schedule/"],
  ["SCU IT help session","Feel free to drop in and out at any time during the scheduled session",true,"https://www.scu.edu/email/cas/college-notes/26-january-23/index.html"],
  ["SCU CASH","No appointment necessary—just walk in, ask your question, and get back to your day.",true,"https://www.scu.edu/business/undergraduates/news/2025-26/career-center-welcome-back-issue.html"],
  ["SCU Bucky's Closet","Shop at SCU’s student-run campus thrift store",false,"https://events.scu.edu/week"],
  ["SCU The Four (Revisited)","examines an exhibition of the same title (The Four) that took place in 1973 through original artworks and archival materials.",false,"https://events.scu.edu/campus-calendar/all"],
  ["SCU Tree Trackers","Spend an hour outdoors monitoring on-campus trees with the Tree Trackers!",false,"https://events.scu.edu/Sustainability/all/tags/event/517127-sustainability-tabling"],
  ["SCU Christmas Tree Decorations","RSVP to let us know you’re coming.",false,"https://events.scu.edu/global-engagement/all"],
  ["SCU Student Recital Sprint","Santa Clara students put their best foot forward!",false,"https://events.scu.edu/campus-calendar/all"],
  ["SCU Posadas Celebration","Join the SCU community in partnership with Unidas Somos Mas Fuertes to celebrate the annual Posadas Celebration",false,"https://events.scu.edu/week"],
  ["SCU Music/artist conversation","Join Renee Billingslea, Teaching Professor, in a walk through of the exhibition",false,"https://events.scu.edu/campus-calendar/all"],
  ["SCU Women’s basketball","Fans who donate a toy will receive a special Santa Clara stocking giveaway!",false,"https://events.scu.edu/week"],
  ["SCU chair massages","Students get a free chair massage during Week 10!",false,"https://events.scu.edu/week"],
  ["UNO Japanese Culture Workshop","Everyone is welcome to join in the fun, come and go as you please!",true,"https://events.unomaha.edu/event/japanese-culture-workshop-2990"],
  ["Northeastern Service-Learning Expo","The event is come and go as you please so stop by and see the amazing achievements from this semester.",true,"https://cssh.northeastern.edu/humanservices/fall-2017-service-learning-expo/"],
  ["UC Davis advising event","an advisor and you can come and go as you please.",true,"https://caes.ucdavis.edu/news/events"],
  ["UNR Career and Internship Fair","Drop in anytime—no pre-registration required",true,"https://events.unr.edu/event/fall-career-and-internship-fair-1399"],
  ["Oregon State Cocoa & CoE Clubs","Drop in anytime — grab a cocoa, meet new people, and find your place in the COE community!",true,"https://events.oregonstate.edu/event/cocoa-coe-clubs"],
  ["UCLA Career Center Open House","Drop in anytime between 11am -- 2pm! RSVP for Event",false,"https://www.community.ucla.edu/event/e85a7cd7-6de8-482d-b222-300e4971da9d"],
  ["Maryland Finding Peace Yoga & Meditation","While this event is a come and go as you please event, you can still let us know you will be attending",true,"https://calendar.umd.edu/finding-peace-yoga-meditation"],
  ["College of the Canyons Resume Refresh","The event is open to the public, with no appointments needed and attendees able to drop in anytime.",true,"https://www.canyons.edu/administration/pio/newsroom/2026-04-02-jobfair.php"],
  ["Pacific University Opportunity Hub Warm-Up","Drop in anytime to share your thoughts and start your weekend on a sweet note!",false,"https://www.pacificu.edu/calendar/opportunity-hub-warm"],
  ["UMass Welcome schedule film screening","Admission is free, but space is limited.",false,"https://www.umass.edu/new-student/welcome-u-fall-2026-full-schedule"],
  ["SCU Grand Reunion remote work","Drop in at any time and find your old (or new) study spot",false,"https://www.scu.edu/alumni/events/reunions/grand-reunion-2026-schedule/"],
  // Second sample: tested after the first revision; NC State's referenced window stays held.
  ["Boston College KPMG Info Session","Come when you can for as long as you can !",true,"https://events.bc.edu/event/kpmg_drop_in_info_session"],
  ["NC State veterinary open house","visitors are invited to drop in for as long as they can within that window.",false,"https://cvm.ncsu.edu/outreach/open-house/"],
  ["Champlain game developer watch party","Drop in and stay for as long as you want.",true,"https://www.champlain.edu/event/game-devs-of-color-live-stream-watch-party-2/2026-09-22/"],
  ["Pomona Coffee & Conversation","Stop by whenever your schedule allows and stay for as long as you’d like.",true,"https://cdo.pomona.edu/events/2026/09/30/coffee-conversation-connect-with-claremont-alumni/"],
  ["Cornell Tatkon event","Pop in and stay for as little or as long as you like.",true,"https://scl.cornell.edu/residential-life/new-student-programs/tatkon-center-first-year-students/spring-2021-events"],
  ["Smith Arts Day film loop","attendees are welcome to drop in anytime and stay for as long as they’d like.",true,"https://www1.smith.edu/your-campus/smitharts/smith-office-arts-sofa/smith-arts-day"],
  ["Dalton State mixer","No registration required—stop by in between classes or stay as long as you like!",true,"https://www.daltonstate.edu/event/student-engagement-mixer/"],
  ["Ozarks Tech mask decorating","Come and go between classes—no registration required!",true,"https://ozarkstech.edu/college-events/mask-decorating-for-fall-ball-mystic-masquerade/"],
  ["Michigan leadership consulting","Drop-in for as long as you need (within our 1-hour windows, see below!)",false,"https://events.umich.edu/event/81842"],
  ["Alabama Fixathon","Registration required: Blackboard Ally Fix Your Content Day Fixathon. During this come-and-go web conference",false,"https://calendar.ua.edu/event/blackboard_ally_fix_your_content_day_fixathon_8800"],
  ["Northeastern ceramics","Drop in anytime during this 2-hour workshop and work at your own pace. To add color and complete your project, participants must attend a follow-up underglaze workshop",false,"https://makerspaces.northeastern.edu/events/ceramics-creatures-critters-mini-figurines-3/"],
  ["UCF New Knight Nurse Celebration","Please refer to your event invitation email or the timeline of events above for your assigned arrival window",false,"https://nursing.ucf.edu/news/faq/events/"],
]

describe('real university organizer wording', () => {
  it.each(examples)('%s', (_name, excerpt, expected, _source) => {
    expect(listingAllowsDropIn(excerpt)).toBe(expected)
  })
})
