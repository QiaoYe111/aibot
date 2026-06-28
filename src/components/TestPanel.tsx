import { useState } from 'react'

export type TestStatus = 'pending' | 'running' | 'pass' | 'fail'

export interface TestResult {
  status: TestStatus
  detail?: string
}

export interface TestItem {
  id: string
  name: string
  status: TestStatus
  detail?: string
  run: () => Promise<TestResult>
}

interface TestPanelProps {
  tests: TestItem[]
}

export default function TestPanel({ tests }: TestPanelProps) {
  const [open, setOpen] = useState(true)
  const [results, setResults] = useState<Record<string, TestResult>>({})

  const runTest = async (test: TestItem) => {
    setResults((prev) => ({
      ...prev,
      [test.id]: { status: 'running' },
    }))
    try {
      const result = await test.run()
      setResults((prev) => ({ ...prev, [test.id]: result }))
    } catch (err) {
      setResults((prev) => ({
        ...prev,
        [test.id]: { status: 'fail', detail: String(err) },
      }))
    }
  }

  const runAll = async () => {
    for (const test of tests) {
      await runTest(test)
    }
  }

  const getStatus = (test: TestItem): TestStatus =>
    results[test.id]?.status || test.status

  const getDetail = (test: TestItem): string =>
    results[test.id]?.detail || test.detail || ''

  const passed = tests.filter((t) => getStatus(t) === 'pass').length

  return (
    <div className="test-panel">
      <div className="test-panel-header">
        <span>
          功能测试面板 ({passed}/{tests.length})
        </span>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            className="test-run-btn"
            onClick={runAll}
            style={{ background: '#fff', color: 'var(--accent)' }}
          >
            全部运行
          </button>
          <button
            className="test-panel-toggle"
            onClick={() => setOpen(!open)}
          >
            {open ? '−' : '+'}
          </button>
        </div>
      </div>
      {open && (
        <div className="test-panel-body">
          {tests.map((test) => (
            <div
              key={test.id}
              className={`test-item ${getStatus(test)}`}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div>{test.name}</div>
                {getDetail(test) && (
                  <div className="test-detail">{getDetail(test)}</div>
                )}
              </div>
              <button
                className="test-run-btn"
                onClick={() => runTest(test)}
                disabled={getStatus(test) === 'running'}
              >
                {getStatus(test) === 'running' ? '运行中...' : '测试'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
