import type { Request, Response } from 'express'
import { HttpError } from '../../shared/http-error.ts'
import { parseInput } from '../../shared/validation.ts'
import type { ProductionRepository } from './production.repository.ts'
import { operatorsQuerySchema, productionQuerySchema, wellParamsSchema } from './production.schemas.ts'

/** Controllers: validam a entrada, chamam o repositório e devolvem JSON. Sem SQL e sem regra de negócio aqui. */
export function createProductionController(repo: ProductionRepository) {
  return {
    listProduction(req: Request, res: Response) {
      const query = parseInput(productionQuerySchema, req.query)
      res.json(repo.findProduction(query))
    },

    getWell(req: Request, res: Response) {
      const { wellId } = parseInput(wellParamsSchema, req.params)
      const well = repo.findWell(wellId)
      if (!well) throw HttpError.notFound(`Poço ${wellId} não encontrado.`)
      res.json(well)
    },

    listPeriods(_req: Request, res: Response) {
      res.json({ data: repo.listPeriods() })
    },

    listOperators(req: Request, res: Response) {
      const query = parseInput(operatorsQuerySchema, req.query)
      res.json(repo.listOperators(query))
    },
  }
}
