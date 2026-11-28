import https from 'node:https'

// Local integration diagnostic. Trust only the development server's certificate.
for (const path of ['/', '/api/books?pageSize=100', '/api/not-a-route']) {
  await new Promise(resolve => {
    const request = https.get({ hostname: 'localhost', port: 7201, path, rejectUnauthorized: false }, response => {
      let body = ''
      response.on('data', chunk => { body += chunk })
      response.on('end', () => {
        console.log(`${path}: HTTP ${response.statusCode}`)
        if (path.startsWith('/api/')) {
          try { const data = JSON.parse(body); console.log(data.items ? `${data.items.length} catalog items` : data.message || 'JSON response') }
          catch { console.log('Response was not JSON.') }
        }
        resolve()
      })
    })
    request.setTimeout(25000, () => request.destroy(new Error('Request timed out')))
    request.on('error', error => { console.log(`${path}: ${error.message}`); resolve() })
  })
}
