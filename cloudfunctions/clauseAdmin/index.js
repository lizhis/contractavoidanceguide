const cloud = require('wx-server-sdk')
const { AdminClient } = require('./adminClient')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const ADMIN_TOKEN = process.env.ADMIN_TOKEN

exports.main = async (event, context) => {
  const { action, data, token } = event

  if (token !== ADMIN_TOKEN) {
    return { success: false, error: 'Unauthorized' }
  }

  const client = new AdminClient(db)

  switch (action) {
    case 'addClause':
      return await client.addClause(data)
    case 'reviewClause':
      return await client.reviewClause(data)
    case 'listClauses':
      return await client.listClauses(data)
    case 'deleteClause':
      return await client.deleteClause(data)
    default:
      return { success: false, error: 'Unknown action' }
  }
}
