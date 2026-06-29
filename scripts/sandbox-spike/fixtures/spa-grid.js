// External, same-origin bundle (allowed by `script-src 'self'`) that hydrates the
// grid — like a real SPA. The serialiser captures the resulting rendered DOM and
// then strips this script from the clone.
(function () {
  var rows = [
    { account: 'Northwind Traders', stage: 'Negotiation', value: '$420,000' },
    { account: 'Contoso Ltd', stage: 'Discovery', value: '$185,500' },
    { account: 'Fabrikam Inc', stage: 'Proposal', value: '$96,200' },
  ]
  var html =
    '<table><thead><tr><th>Account</th><th>Stage</th><th>Value</th></tr></thead><tbody>'
  rows.forEach(function (r) {
    html +=
      '<tr><td class="acct">' + r.account + '</td><td>' + r.stage + '</td><td>' + r.value + '</td></tr>'
  })
  html += '</tbody></table>'
  document.getElementById('grid').innerHTML = html
})()
