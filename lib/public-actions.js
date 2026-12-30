import {calculateFit,exampleProof} from './engine.js'
export const emptySchema=()=>({type:'object',properties:{},additionalProperties:false})
const number=(title,minimum,maximum,type='number')=>({type,description:title,minimum,maximum})
const fields={
  pixels:number('Image width in pixels',1,64000,'integer'),
  placedMm:number('Width on the final printed page in mm',0.1,450),
  referenceMm:number('Original design width in mm',5,500),
  sourcePt:number('Smallest embedded text in pt at the reference width. Zero only when there is no embedded text.',0,150),
  minimumPt:number('Smallest acceptable printed text in pt',3,9),
  targetPpi:number('Lowest acceptable pixels per printed inch',72,2400)
}
export function publicActions() {
  return [
    {name:'sample_proof',effect:'read',inputSchema:emptySchema(),
      description:'Read a public synthetic four-map example with its formulas, measured layout, and alternatives. Never reads the visitor’s work.',
      execute:()=>exampleProof()},
    {name:'calculate_fit',effect:'read',
      description:'Check a hypothetical panel using six numbers the visitor supplies. Does not open files or inspect a live sheet. Ask for missing inputs.',
      inputSchema:{type:'object',properties:fields,required:Object.keys(fields),additionalProperties:false},execute:calculateFit}
  ]
}
