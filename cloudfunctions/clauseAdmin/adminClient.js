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
        // 审核通过：从 clause_candidates 复制到 contract_clauses（ADD 新文档，不是 UPDATE）
        const addData = {
          clause_text: updatedFields.clause_text,
          clause_type: updatedFields.clause_type,
          risk_level: updatedFields.risk_level,
          analysis: updatedFields.analysis || '',
          suggestions: updatedFields.suggestions || '',
          counter_speech: updatedFields.counter_speech || '',
          status: 1,
          created_at: new Date(),
          updated_at: new Date()
        }
        const result = await this.db.collection(COLLECTION).add({ data: addData })

        // 将 clause_candidates 中的该条状态改为已处理（status=1 表示已入库）
        await this.db.collection(CANDIDATES).doc(id).update({
          data: { status: 1, updated_at: new Date() }
        })
        return { success: true, id: result.id }
      } else {
        // 审核拒绝：更新 clause_candidates 状态为 2
        await this.db.collection(CANDIDATES).doc(id).update({
          data: { status: 2, updated_at: new Date() }
        })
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
