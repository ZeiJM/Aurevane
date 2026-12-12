'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { ItemDetails } from '@/components/character/item-details'
import type {
  WorkshopCraftCommand,
  WorkshopCraftResult,
  WorkshopRecipe,
  WorkshopView,
} from '@/lib/workshop/workshop'
import styles from './crafting-workshop.module.css'

const endpoint = '/api/character/workshop'

function recipeReady(recipe: WorkshopRecipe) {
  return !recipe.missingMaterials && recipe.outputFits
}

function CraftingRecipe({
  recipe,
  disabled,
  craft,
}: {
  recipe: WorkshopRecipe
  disabled: boolean
  craft(): void
}) {
  return (
    <article aria-labelledby="workshop-output" className={styles.recipe}>
      <header className={styles.output}>
        {recipe.output.artworkSrc ? (
          <Image src={recipe.output.artworkSrc} width={80} height={80} alt="" />
        ) : null}
        <div>
          <h2 id="workshop-output">{recipe.output.name}</h2>
          <p>{recipe.output.description}</p>
        </div>
      </header>
      <details className={styles.preview}>
        <summary>Inspect Item</summary>
        <ItemDetails key={recipe.output.id} item={recipe.output} showName={false} />
      </details>
      <ul className={styles.ingredients} aria-label="Recipe ingredients">
        {recipe.ingredients.map((input) => {
          const missing = Math.max(input.required - input.owned, 0)
          return (
            <li key={input.itemId}>
              <div>
                <strong>{input.name}</strong>
                <span>{input.owned} available</span>
              </div>
              <div>
                <span>{input.required} needed</span>
                {missing ? <strong className={styles.missing}>Missing {missing}</strong> : null}
              </div>
            </li>
          )
        })}
      </ul>
      <footer className={styles.craftActions}>
        <p>{recipe.outputFits ? 'Goes to Battle Items.' : 'Make room in Battle Items first.'}</p>
        <button
          aria-label={`Craft ${recipe.outputQuantity} × ${recipe.output.name}`}
          className={styles.craft}
          disabled={disabled || !recipeReady(recipe)}
          onClick={craft}
          type="button"
        >
          Craft {recipe.outputQuantity} ×
        </button>
      </footer>
    </article>
  )
}

export function CraftingWorkshop({
  characterId,
  initialView,
}: {
  characterId: string
  initialView: WorkshopView | null
}) {
  const [view, setView] = useState(initialView)
  const [filter, setFilter] = useState<'all' | 'ready'>('all')
  const [selectedId, setSelectedId] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [error, setError] = useState<string>()
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const [pending, setPending] = useState(false)
  const [retry, setRetry] = useState<WorkshopCraftCommand>()
  const inFlight = useRef(false)
  const shown = (view?.recipes ?? []).filter(
    (recipe) => filter === 'all' || (!view?.battleLocked && recipeReady(recipe)),
  )
  const selected = shown.find((recipe) => recipe.id === selectedId) ?? shown[0]

  async function refresh() {
    if (inFlight.current || retry) return
    inFlight.current = true
    setPending(true)
    setNotice(undefined)
    setError(undefined)
    try {
      const response = await fetch(endpoint, { cache: 'no-store' })
      const data = (await response.json()) as {
        view?: WorkshopView
        error?: { message: string }
      }
      if (!response.ok || !data.view) {
        setError(data.error?.message ?? 'Crafting is unavailable right now.')
      } else if (data.view.characterId !== characterId) {
        setNeedsRefresh(true)
        setError('The selected character changed. Reopen Crafting.')
      } else {
        setView(data.view)
        setNeedsRefresh(false)
      }
    } catch {
      setError('Could not refresh the recipes. Try again.')
    } finally {
      setPending(false)
      inFlight.current = false
    }
  }

  async function submit(command: WorkshopCraftCommand) {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    setNotice(undefined)
    setError(undefined)
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(command),
      })
      if (response.status >= 500) throw new Error('Craft result unavailable')
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: { message: string }
        } | null
        setRetry(undefined)
        setNeedsRefresh(true)
        setError(data?.error?.message ?? 'Could not craft the recipe. Refresh and try again.')
        return
      }
      const { view: nextView, receipt } = (await response.json()) as WorkshopCraftResult
      if (nextView.characterId !== characterId || receipt.requestId !== command.requestId)
        throw new Error('Craft result did not match the request')
      setView(nextView)
      setRetry(undefined)
      setNotice(`Added ${receipt.quantity} × ${receipt.outputName} to Battle Items.`)
    } catch {
      setRetry(command)
      setError('The craft result is unknown. Check the same request before crafting again.')
    } finally {
      setPending(false)
      inFlight.current = false
    }
  }

  function craft() {
    if (!view || !selected || !recipeReady(selected) || view.battleLocked || retry || needsRefresh)
      return
    void submit({
      characterId,
      expectedRevision: view.revision,
      recipeId: selected.id,
      recipeVersion: selected.version,
      quote: selected.quote,
      requestId: crypto.randomUUID(),
    })
  }

  return (
    <section className={styles.workshop}>
      <header className={styles.header}>
        <div>
          <h1>Crafting</h1>
          <p>
            Turn carried materials into battle supplies. Your starter kit includes materials for
            field recipes.
          </p>
        </div>
        <nav aria-label="Crafting">
          <Link href="/game/professions">Professions</Link>
          <Link href="/game/loadout/items">Open Items</Link>
        </nav>
      </header>
      <div className={styles.toolbar}>
        <div aria-label="Filter recipes" role="group" className={styles.filters}>
          <button aria-pressed={filter === 'all'} onClick={() => setFilter('all')} type="button">
            All Recipes
          </button>
          <button
            aria-pressed={filter === 'ready'}
            onClick={() => setFilter('ready')}
            type="button"
          >
            Can Craft
          </button>
        </div>
        <button
          disabled={pending}
          onClick={() => void (retry ? submit(retry) : refresh())}
          type="button"
        >
          {retry ? 'Check craft result' : 'Refresh recipes'}
        </button>
      </div>
      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {view?.battleLocked ? <p className={styles.notice}>Finish your battle to craft.</p> : null}
      {!view && !error ? (
        <p className={styles.notice}>
          Crafting is unavailable right now. Refresh the recipes to try again.
        </p>
      ) : null}
      {view && !selected ? (
        <p className={styles.notice}>
          {filter === 'ready'
            ? 'No recipes are ready. Open All Recipes to see what you need.'
            : 'No field recipes are available.'}
        </p>
      ) : null}
      {selected ? (
        <div className={styles.workspace}>
          <ul className={styles.recipeList} aria-label="Field recipes">
            {shown.map((recipe) => (
              <li key={recipe.id}>
                <button
                  aria-pressed={recipe.id === selected.id}
                  onClick={() => setSelectedId(recipe.id)}
                  type="button"
                >
                  <span>{recipe.output.name}</span>
                  <small>
                    {recipe.missingMaterials
                      ? 'Missing materials'
                      : recipe.outputFits
                        ? 'Materials ready'
                        : 'Inventory full'}
                  </small>
                </button>
              </li>
            ))}
          </ul>
          <CraftingRecipe
            key={selected.id}
            recipe={selected}
            disabled={pending || Boolean(retry) || needsRefresh || Boolean(view?.battleLocked)}
            craft={craft}
          />
        </div>
      ) : null}
    </section>
  )
}
