export interface ParsedStudentRow {
  student_id: string
  name: string
  password?: string
  phone?: string | null
  faculty?: string | null
  department?: string | null
}

// ─── Shared column-mapping logic ───────────────────────────────────────────────

function mapColumns(grid: string[][]): {
  idCol: number
  nameCol: number
  phoneCol: number
  pwdCol: number
  facultyCol: number
  deptCol: number
  dataRows: string[][]
} {
  const idKeywords = [
    'student_id', 'student id', 'studentid', 'std_id', 'id_no',
    'reg_no', 'roll_no', 'roll', 'admission_no', 'matric_no', 'id',
  ]
  const nameKeywords = ['student_name', 'student name', 'name', 'full_name', 'fullname', 'student']
  const phoneKeywords = ['phone', 'mobile', 'tel', 'telephone', 'contact', 'phone_number']
  const pwdKeywords = ['password', 'pass', 'pwd']
  const facultyKeywords = ['faculty', 'faculty_name', 'fac']
  const deptKeywords = ['department', 'dept', 'department_name', 'dept_name']

  let idCol = -1, nameCol = -1, pwdCol = -1, phoneCol = -1, facultyCol = -1, deptCol = -1, hasHeader = false
  const headerRow = grid[0]

  for (let c = 0; c < headerRow.length; c++) {
    // Strip BOM and any non-alphanumeric chars for robust header matching
    const cleanHeader = headerRow[c]
      .replace(/^\uFEFF/, '')
      .toLowerCase()
      .replace(/[^a-z0-9_ ]/g, '')
      .trim()

    if (idKeywords.includes(cleanHeader)) { idCol = c; hasHeader = true }
    else if (nameKeywords.includes(cleanHeader)) { nameCol = c; hasHeader = true }
    else if (phoneKeywords.includes(cleanHeader)) { phoneCol = c; hasHeader = true }
    else if (pwdKeywords.includes(cleanHeader)) { pwdCol = c; hasHeader = true }
    else if (facultyKeywords.includes(cleanHeader)) { facultyCol = c; hasHeader = true }
    else if (deptKeywords.includes(cleanHeader)) { deptCol = c; hasHeader = true }
  }

  const dataRows = hasHeader ? grid.slice(1) : grid

  // Fallback: auto-detect columns when no recognised headers
  if ((idCol === -1 || nameCol === -1) && dataRows.length > 0) {
    const sample = dataRows[0]

    const col0IsRowIndex = dataRows.every((r) => {
      const val = (r[0] ?? '').replace(/[^0-9]/g, '')
      return val.length > 0 && Number(val) > 0 && Number(val) < 10000 && !/[a-zA-Z]/.test(r[0] ?? '')
    })

    if (col0IsRowIndex && sample.length >= 3) {
      idCol = 1; nameCol = 2
      if (sample.length >= 4) phoneCol = 3
    } else if (sample.length >= 2) {
      const col0 = sample[0] ?? ''
      const col1 = sample[1] ?? ''
      const col0HasSpaces = col0.includes(' ')
      const col1HasSpaces = col1.includes(' ')
      const col0IsId = /^[A-Za-z0-9_-]+$/.test(col0) && !col0HasSpaces

      if (col0IsId && col1HasSpaces) { idCol = 0; nameCol = 1 }
      else if (col0HasSpaces && !col1HasSpaces) { idCol = 1; nameCol = 0 }
      else { idCol = 0; nameCol = 1 }
    }
  }

  if (idCol === -1) idCol = 0
  if (nameCol === -1) nameCol = 1

  return { idCol, nameCol, phoneCol, pwdCol, facultyCol, deptCol, dataRows }
}

function extractRows(
  dataRows: string[][],
  idCol: number,
  nameCol: number,
  phoneCol: number,
  pwdCol: number,
  facultyCol: number = -1,
  deptCol: number = -1,
): { rows: ParsedStudentRow[]; parseErrors: string[] } {
  const rows: ParsedStudentRow[] = []
  const parseErrors: string[] = []

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i]
    const rawId   = String(row[idCol]   ?? '').trim()
    const rawName = String(row[nameCol] ?? '').trim()
    const rawPwd  = pwdCol  !== -1 && row[pwdCol]  ? String(row[pwdCol]).trim()  : ''
    const rawPhone = phoneCol !== -1 && row[phoneCol] ? String(row[phoneCol]).trim() : null
    const rawFaculty = facultyCol !== -1 && row[facultyCol] ? String(row[facultyCol]).trim() : null
    const rawDept = deptCol !== -1 && row[deptCol] ? String(row[deptCol]).trim() : null

    if (!rawId && !rawName) continue // blank line
    if (!rawId || !rawName) {
      parseErrors.push(`Row ${i + 1}: missing required Student ID or Name`)
      continue
    }

    rows.push({
      student_id: rawId,
      name: rawName,
      password: rawPwd && rawPwd.length >= 4 ? rawPwd : rawId,
      phone: rawPhone || null,
      faculty: rawFaculty || null,
      department: rawDept || null,
    })
  }

  return { rows, parseErrors }
}

// ─── CSV parser ────────────────────────────────────────────────────────────────

export function parseStudentCsv(rawText: string): { rows: ParsedStudentRow[]; parseErrors: string[] } {
  if (!rawText || !rawText.trim()) {
    return { rows: [], parseErrors: ['CSV file is empty'] }
  }

  // Strip UTF-8 BOM if present
  const text = rawText.replace(/^\uFEFF/, '')

  const rawLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (rawLines.length === 0) {
    return { rows: [], parseErrors: ['No data found in CSV'] }
  }

  const grid: string[][] = []
  for (const line of rawLines) {
    const row: string[] = []
    let current = ''
    let insideQuotes = false
    // Detect delimiter per-line to handle mixed files
    const delimiter = line.includes(';') && !line.includes(',') ? ';' : ','

    for (let i = 0; i < line.length; i++) {
      const char = line[i]
      if (char === '"') {
        if (insideQuotes && line[i + 1] === '"') { current += '"'; i++ }
        else insideQuotes = !insideQuotes
      } else if (char === delimiter && !insideQuotes) {
        row.push(current.trim()); current = ''
      } else {
        current += char
      }
    }
    row.push(current.trim())
    if (row.some((c) => c.length > 0)) grid.push(row)
  }

  if (grid.length === 0) {
    return { rows: [], parseErrors: ['No readable rows found in CSV'] }
  }

  const { idCol, nameCol, phoneCol, pwdCol, facultyCol, deptCol, dataRows } = mapColumns(grid)
  return extractRows(dataRows, idCol, nameCol, phoneCol, pwdCol, facultyCol, deptCol)
}

// ─── Excel parser (uses SheetJS loaded from CDN / bundled) ────────────────────

export async function parseStudentExcel(
  buffer: ArrayBuffer,
): Promise<{ rows: ParsedStudentRow[]; parseErrors: string[] }> {
  // Dynamic import so the bundle only loads xlsx when needed
  const XLSX = await import('xlsx')
  const wb = XLSX.read(buffer, { type: 'array' })
  const wsName = wb.SheetNames[0]
  if (!wsName) return { rows: [], parseErrors: ['Excel file has no sheets'] }

  const ws = wb.Sheets[wsName]
  // header:1 gives us a 2-D array of raw values
  const grid: string[][] = XLSX.utils
    .sheet_to_json<(string | number | boolean | null)[]>(ws, { header: 1, defval: '' })
    .filter((r) => r.some((c) => String(c ?? '').trim() !== ''))
    .map((r) => r.map((c) => String(c ?? '').trim()))

  if (grid.length === 0) return { rows: [], parseErrors: ['Excel sheet is empty'] }

  const { idCol, nameCol, phoneCol, pwdCol, facultyCol, deptCol, dataRows } = mapColumns(grid)
  return extractRows(dataRows, idCol, nameCol, phoneCol, pwdCol, facultyCol, deptCol)
}
