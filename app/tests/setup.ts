// jsdom has no scrolling, and logs "Not implemented: window.scrollTo" for every page change.
// Views scroll to the top when the page changes, so give them a quiet stand-in.
if (typeof window !== 'undefined') window.scrollTo = () => {}
