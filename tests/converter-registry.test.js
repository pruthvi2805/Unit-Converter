import { describe, expect, it } from 'vitest'
import { allConverters, categories, siteStats } from '../src/data/converterRegistry.js'
import { classifyHandlerResult, getConverterHandler } from '../src/lib/converterHandlers.js'

describe('converter registry', () => {
  it('keeps site stats and category counts in sync', () => {
    expect(siteStats.categoryCount).toBe(categories.length)
    expect(siteStats.converterCount).toBe(allConverters.length)
  })

  it('gives every converter the metadata required by the UI contract', () => {
    const paths = new Set()

    for (const converter of allConverters) {
      expect(converter.path).toMatch(/^\/[a-z0-9-]+\/[a-z0-9-]+$/)
      expect(paths.has(converter.path)).toBe(false)
      paths.add(converter.path)

      expect(converter.handlerKey).toBeTruthy()
      expect(converter.kind).toBeTruthy()
      expect(converter.description).toBeTruthy()
      expect(converter.formula).toBeTruthy()
      expect(converter.inputExamples.length).toBeGreaterThan(0)
      expect(converter.searchAliases.length).toBeGreaterThan(0)
      expect(converter.emptyStateMessage).toBeTruthy()
      expect(converter.path.startsWith('/currency')).toBe(false)
    }
  })

  it('covers every registered converter with a working handler sample', () => {
    for (const converter of allConverters) {
      const handler = getConverterHandler(converter.handlerKey)
      expect(handler, converter.id).toBeTruthy()

      for (const sample of converter.inputExamples) {
        const validation = handler.validate?.(sample, converter.fromUnit.id, converter.toUnit.id)
        expect(validation?.state, `${converter.id} validation (${sample})`).not.toBe('invalid')

        const result = handler.convert(sample, converter.fromUnit.id, converter.toUnit.id)
        const classification = classifyHandlerResult(result)
        expect(classification.state, `${converter.id} conversion (${sample})`).toBe('success')

        if (converter.supportsSwap) {
          const swapValidation = handler.validate?.(result, converter.toUnit.id, converter.fromUnit.id)
          expect(swapValidation?.state, `${converter.id} swap validation (${result})`).not.toBe('invalid')

          const swapResult = handler.convert(result, converter.toUnit.id, converter.fromUnit.id)
          const swapClassification = classifyHandlerResult(swapResult)
          expect(swapClassification.state, `${converter.id} swap conversion (${result})`).toBe('success')
        }
      }
    }
  })

  it('rejects non-numeric ASCII codes and non-positive loan years', () => {
    const ascii = getConverterHandler('ascii-converter')
    expect(ascii.convert('abc', 'ascii', 'char')).toBe('Invalid input')
    expect(ascii.convert('65 66', 'ascii', 'char')).toBe('AB')

    const loan = getConverterHandler('loan-calculator')
    expect(loan.convert('100000, 5, 0')).toBe('Use principal, rate, years, and optional payments per year.')
    expect(classifyHandlerResult(loan.convert('100000, 5, 10')).state).toBe('success')

    const bmi = getConverterHandler('bmi-extended')
    expect(bmi.convert('70, 0')).toBe('Use weight in kilograms and height in meters.')
    expect(bmi.convert('-70, 1.75')).toBe('Use weight in kilograms and height in meters.')

    const circle = getConverterHandler('circle-calculator')
    expect(circle.convert('r=-5')).toBe('Use r=, d=, c=, or a= with a numeric value.')

    const binary = getConverterHandler('binary-converter')
    expect(binary.convert('123abc', 'dec', 'bin')).toBe('Invalid')
  })
})
