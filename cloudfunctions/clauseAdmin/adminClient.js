const COLLECTION = 'contract_clauses'
const CANDIDATES = 'clause_candidates'

class AdminClient {
  constructor(db) {
    this.db = db
  }

  async addClause(data) {
    const { clause_text, clause_type, risk_level = 'medium', analysis, suggestions, counter_speech } = data

    if (!clause_text || !clause_type) {
      return { success: false, error: 'Missing required fields: clause_text, clause_type' }
    }

    try {
      const result = await this.db.collection(COLLECTION).add({
        data: {
          clause_text,
          clause_type,
          risk_level,
          analysis: analysis || '',
          suggestions: suggestions || '',
          counter_speech: counter_speech || '',
          status: 1,
          created_at: new Date(),
          updated_at: new Date()
        }
      })
      return { success: true, id: result.id }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  async reviewClause(data) {
    const { id, approved, ...updatedFields } = data

    if (!id || approved === undefined) {
      return { success: false, error: 'Missing required fields: id, approved' }
    }

    try {
      if (approved === true) {
        // Update contract_clauses and set status=1
        const updateData = {
          ...updatedFields,
          status: 1,
          updated_at: new Date()
        }
        await this.db.collection(COLLECTION).doc(id).update({ data: updateData })
        return { success: true }
      } else {
        // Update clause_candidates and set status=2
        const updateData = {
          ...updatedFields,
          status: 2,
          updated_at: new Date()
        }
        await this.db.collection(CANDIDATES).doc(id).update({ data: updateData })
        return { success: true }
      }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  async listClauses(data) {
    const {
      collection = CANDIDATES,
      status,
      clause_type,
      page = 1,
      pageSize = 20
    } = data

    try {
      const where = {}
      if (status !== undefined) where.status = status
      if (clause_type) where.clause_type = clause_type

      const offset = (page - 1) * pageSize

      const countResult = await this.db.collection(collection).where(where).count()
      const total = countResult.total

      const listResult = await this.db.collection(collection)
        .where(where)
        .orderBy('created_at', 'desc')
        .skip(offset)
        .limit(pageSize)
        .get()

      return {
        success: true,
        data: listResult.data,
        total,
        page,
        pageSize
      }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }

  async deleteClause(data) {
    const { id, collection: collectionName = CANDIDATES } = data

    if (!id) {
      return { success: false, error: 'Missing required field: id' }
    }

    try {
      await this.db.collection(collectionName).doc(id).remove()
      return { success: true }
    } catch (err) {
      return { success: false, error: err.message }
    }
  }
}

module.exports = { AdminClient }
