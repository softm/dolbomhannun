// Location failures belong to the requesting action, not the restored map.
(function (root) {
  'use strict'
  const locationInfo = error => root.CareLocation.info(error)
/* shared start */
// hannun-map-web 0.4.33 · scripts/sync-location-feedback.mjs
function locationFeedback(error, {manual = false} = {}) {
  if (!manual || !error || error.name === 'AbortError') return 'silent'
  return ['denied', 'policy'].includes(locationInfo(error).reason) ? 'settings' : 'toast'
}
/* shared end */
  root.careMapLocationFeedback = function (error, retry, toast, fallback = false) {
    const action = locationFeedback(error, {manual:true})
    if (!fallback && action !== 'silent' && typeof root.careLocationHelp === 'function') return root.careLocationHelp(error,retry)
    if (action === 'settings') root.CareLocation.showNotice(error, retry)
    if (action === 'toast') toast(locationInfo(error).title)
  }
})(window)
