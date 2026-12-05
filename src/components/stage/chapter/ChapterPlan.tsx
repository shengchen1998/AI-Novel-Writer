import { useEffect, useRef, useState } from 'react'
import { blueprintWritePrefill } from '../../../services/chapter-write-launch'
import type { EditorTab } from '../../../stores/editor-store'
import { useDraftStore } from '../../../stores/draft-store'
import { currentInterfaceLocale, useLocaleStore } from '../../../stores/locale-store'
import { navigate } from '../../../stores/navigation/navigation-intents'
import { useStageStore } from '../../../stores/navigation/stage-store'
import { openBuiltinEditor } from '../../../stores/open-builtin-editor'
import { useProjectStore } from '../../../stores/project-store'
import { ipc } from '../../../services/ipc-client'
import { authorErrorOr, caughtFailure, failureText, resultFailure } from '../../../i18n/app-errors'
import { note } from '../../../shared/failure'
import { captureProjectSession, isProjectSessionCurrent } from '../../project-session-gate'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { toast } from '../../ui/Toast'
import { useStageView } from '../use-stage-work'
import WriteChapterPopover from '../write/WriteChapterPopover'
import { openDraftInChapterView, swapChapterTab } from './chapter-tab-routing'
import ChapterHead from './ChapterHead'
import DeletionCleanupNotices from './DeletionCleanupNotices'
import ReplacementImpactNotices from './ReplacementImpactNotices'
import { useChapterBlueprint } from './use-chapter-blueprint'
import { useDraftUnits } from '../../../hooks/useDraftUnits'
import { getChapterRoleLabels } from '../../../shared/chapter-role'

export default function ChapterPlan({ tab, chapterNumber, projectKey }: { tab: EditorTab; chapterNumber: number; projectKey: string }) {
  const text = useLocaleStore(s => s.text)
  const draftUnits = useDraftUnits()
  const focus = useStageStore(s => s.focus)
  const wordsPerChapter = useProjectStore(s => s.currentProject?.novelConfig.wordsPerChapter)
  const { blueprint, failed: blueprintFailed, reload: reloadBlueprint } = useChapterBlueprint(chapterNumber, projectKey)
  const { chapters } = useStageView()
  const row = chapters.find(candidate => candidate.number === chapterNumber)
  const roleLabels = getChapterRoleLabels(blueprint?.role)
  const draft = row?.draft ?? null
  const [creatingAuthorDraft, setCreatingAuthorDraft] = useState(false)
  const creatingAuthorDraftRef = useRef(false)

  useEffect(() => {
    const session = captureProjectSession(useProjectStore.getState().currentProject)
    if (!draft || !session) return
    void swapChapterTab(tab.id, () => openDraftInChapterView(draft, row?.title ?? '', session))
  }, [draft, row?.title, tab.id])

  const writeRequest = useStageStore(s => s.writeRequest)
  useEffect(() => {
    if (blueprint === null && writeRequest?.chapterNumber === chapterNumber) useStageStore.setState({ writeRequest: null })
  }, [blueprint, chapterNumber, writeRequest])

  const editBlueprint = () => openBuiltinEditor('chapter-card-editor', text('章节蓝图', 'Chapter blueprint', '章のブループリント'), 'chapter-card', undefined, chapterNumber)
  const target = wordsPerChapter && wordsPerChapter > 0 ? draftUnits.amount(wordsPerChapter) : null

  const createAuthorDraft = async () => {
    const session = captureProjectSession(useProjectStore.getState().currentProject)
    if (!session || row?.running || creatingAuthorDraftRef.current) return
    creatingAuthorDraftRef.current = true
    setCreatingAuthorDraft(true)
    const refreshChapterDrafts = () => useDraftStore.getState().loadChapterDrafts(chapterNumber, session.projectPath, session)
    try {
      const created = await ipc.invokeWithProjectSession(session, 'db:draft-create', {
        chapterNumber, version: 1, source: 'author', content: '', wordCount: 0, sourceDependencies: [], onlyWhenChapterEmpty: true,
      }, session.projectPath)
      if (!created.success || created.id === undefined) {
        const failure = authorErrorOr(currentInterfaceLocale(), resultFailure(created), note('创建作者草稿失败', 'Could not create the author draft', '作者草稿を作成できませんでした'))
        await refreshChapterDrafts()
        throw failure
      }
      await refreshChapterDrafts()
      if (!isProjectSessionCurrent(session)) return
      const draft = useDraftStore.getState().draftsByChapter[chapterNumber]?.find(candidate => candidate.id === created.id)
      if (!draft) throw new Error(text('创建后没能读到作者草稿，请重新打开本章', 'The author draft was created but could not be read. Reopen this chapter.', '作者草稿は作成されましたが、読み込めませんでした。この章を開き直してください。'))
      await swapChapterTab(tab.id, () => openDraftInChapterView(draft, row?.title ?? '', session))
    } catch (error) {
      toast.error(failureText(currentInterfaceLocale(), caughtFailure(error), { fallback: note('创建作者草稿失败', 'Could not create the author draft', '作者草稿を作成できませんでした') }))
    } finally {
      creatingAuthorDraftRef.current = false
      setCreatingAuthorDraft(false)
    }
  }

  return (
    <div className="stage-ch" data-focus={focus || undefined}>
      <div className="stage-ch-scroll">
        <article className="stage-ch-page">
          <ChapterHead
            chapterNumber={chapterNumber}
            role={blueprint?.role}
            title={blueprint?.title ?? row?.title ?? ''}
            step={0}
            focus={focus}
            version={(
              <span className="stage-ch-version stage-ch-version-chip">
                {target ? text(`尚无草稿 · 目标 ${target}`, `No draft yet · target ${target}`, `草稿なし・目標${target}`) : text('尚无草稿', 'No draft yet', '草稿なし')}
              </span>
            )}
          />
          <div className="stage-ch-actions">
            {blueprint && <WriteChapterPopover chapterNumber={chapterNumber} blueprint={blueprintWritePrefill(blueprint)} label={text('AI 写作', 'AI writing', 'AIで執筆')} align="start" />}
            <Button variant={blueprint ? 'secondary' : 'primary'} disabled={creatingAuthorDraft || row?.running} aria-busy={creatingAuthorDraft} onClick={() => void createAuthorDraft()}>{creatingAuthorDraft ? text('正在创建…', 'Creating…', '作成中…') : text('自己写', 'Write it myself', '自分で書く')}</Button>
            <span className="stage-ch-hint">
              {blueprint
                ? row?.running
                  ? text('这一章正在写，完成后会在这里换成草稿', 'This chapter is being written; the draft replaces this page when it is done', 'この章を執筆中です。完了すると、ここに草稿が表示されます。')
                  : text('AI 按本章蓝图写作，也可以自己从空白正文开始', 'AI writes from this chapter’s blueprint, or you can start with a blank page', 'AIがこの章のブループリントに沿って執筆します。空白の本文から自分で書くこともできます。')
                : text('从空白正文开始，输入或粘贴后按现有方式保存', 'Start with a blank page; type or paste, then save as usual', '空白の本文から始めます。入力または貼り付け後、いつもどおり保存してください。')}
            </span>
          </div>
          <div className="stage-ch-notices">
            <DeletionCleanupNotices projectKey={projectKey} chapterNumber={chapterNumber} />
            <ReplacementImpactNotices projectKey={projectKey} chapterNumber={chapterNumber} showOwn={false} />
            {row?.running && (
              <Notice
                tone="info"
                title={text('正在写这一章', 'Writing this chapter', 'この章を執筆中')}
                actions={<Button variant="secondary" size="sm" onClick={() => navigate({ kind: 'run', facet: 'output' })}>{text('查看运行', 'Open run', '実行状況を見る')}</Button>}
              />
            )}
            {blueprintFailed && (
              <Notice
                tone="warn"
                title={text('读取本章蓝图失败', 'Could not read this chapter’s blueprint', 'この章のブループリントを読み込めませんでした。')}
                actions={<Button variant="secondary" size="sm" onClick={reloadBlueprint}>{text('重新读取', 'Read again', '再読み込み')}</Button>}
              >
                {text('写作此章按本章蓝图写，读到之后才能开始。', 'Writing follows this chapter’s blueprint, so it can start once the blueprint is read.', 'この章の執筆は、ブループリントを読み込んでから開始できます。')}
              </Notice>
            )}
            {blueprint === null && (
              <Notice
                tone="warn"
                title={text('这一章还没有蓝图', 'This chapter has no blueprint yet', 'この章にはまだブループリントがありません。')}
                actions={<Button variant="secondary" size="sm" onClick={editBlueprint}>{text('去蓝图规划', 'Plan it in the blueprint', 'ブループリントで計画')}</Button>}
              >
                {text('写作此章按蓝图写，先在蓝图里规划这一章。', 'Writing follows the blueprint, so plan this chapter there first.', '先にブループリントでこの章を計画してから、執筆してください。')}
              </Notice>
            )}
          </div>
          {blueprint && (
            <section className="stage-ch-plan" aria-label={text('本章蓝图', 'Chapter blueprint', 'この章のブループリント')}>
              <div className="stage-ch-plan-head">
                <h2 className="stage-ch-plan-title">{text('本章蓝图', 'Chapter blueprint', 'この章のブループリント')}<small>{text('只读 · 写作以此为准', 'Read-only · writing follows it', '読み取り専用・執筆時の指針')}</small></h2>
                <Button variant="text" size="sm" onClick={editBlueprint}>{text('在蓝图中编辑', 'Edit in blueprint', 'ブループリントで編集')}</Button>
              </div>
              <dl className="stage-ch-plan-grid">
                <dt>{text('定位', 'Role', '章の役割')}</dt><dd>{roleLabels ? text(roleLabels.zhCN, roleLabels.enUS, roleLabels.jaJP) : blueprint.role || '—'}</dd>
                <dt>{text('出场角色', 'Characters', '登場人物')}</dt>
                <dd>{blueprint.characters.length > 0
                  ? <span className="stage-ch-chips">{blueprint.characters.map(name => <span key={name} className="stage-ch-chip">{name}</span>)}</span>
                  : '—'}</dd>
                <dt>{text('本章目的', 'Purpose', 'この章の目的')}</dt><dd>{blueprint.purpose || '—'}</dd>
                <dt>{text('关键事件', 'Key events', '主な出来事')}</dt><dd>{blueprint.keyEvents || '—'}</dd>
                {blueprint.userGuidance && <><dt>{text('作者指导', 'Author guidance', '作者の指示')}</dt><dd>{blueprint.userGuidance}</dd></>}
              </dl>
            </section>
          )}
          {blueprint && !row?.running && (
            <div className="stage-ch-blank">
              <b>{text('这一章还是空白', 'This chapter is still blank', 'この章はまだ白紙です。')}</b>
              {text('点「AI 写作」按上面的蓝图生成，或点「自己写」从空白正文开始。', 'Choose “AI writing” to draft from the blueprint above, or “Write it myself” to start with a blank page.', '「AIで執筆」を選ぶと上のブループリントから草稿を生成します。「自分で書く」を選ぶと空白の本文から始められます。')}
            </div>
          )}
        </article>
      </div>
    </div>
  )
}
