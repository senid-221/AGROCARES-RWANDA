import type { DomainKind, SpeciesOption, SymptomOption } from "../types";

export const CROP_SPECIES: SpeciesOption[] = [
  { id: "maize", label: "Maize / Corn", iconKey: "maize" },
  { id: "tomato", label: "Tomato / Pepper", iconKey: "tomato" },
  { id: "rice", label: "Rice / Grain", iconKey: "rice" },
  { id: "cassava", label: "Cassava / Potato", iconKey: "cassava" },
  { id: "beans", label: "Beans / Other", iconKey: "beans" },
];

export const ANIMAL_SPECIES: SpeciesOption[] = [
  { id: "cattle", label: "Cattle / Cow", iconKey: "cattle" },
  { id: "goat", label: "Goat / Sheep", iconKey: "goat" },
  { id: "poultry", label: "Chicken / Poultry", iconKey: "poultry" },
  { id: "swine", label: "Pig / Other", iconKey: "swine" },
];

export const CROP_SYMPTOMS: SymptomOption[] = [
  {
    id: "yellow-leaves",
    label: "Yellowing Leaves",
    hint: "Leaves turning pale or yellow",
    iconKey: "yellowLeaves",
  },
  {
    id: "dark-spots",
    label: "Dark Spots or Rings",
    hint: "Brown, black, or rust patches",
    iconKey: "leafSpots",
  },
  {
    id: "wilting",
    label: "Wilting or Drooping",
    hint: "Plant bends even after watering",
    iconKey: "wilting",
  },
  {
    id: "powdery-coat",
    label: "White or Gray Coating",
    hint: "Dusty mold on leaves or stems",
    iconKey: "powdery",
  },
  {
    id: "pest-holes",
    label: "Chewed Leaves or Holes",
    hint: "Bite marks, worms, or insects",
    iconKey: "pestHoles",
  },
  {
    id: "stem-rot",
    label: "Soft Stem or Root Rot",
    hint: "Mushy base or bad smell",
    iconKey: "rootRot",
  },
];

export const ANIMAL_SYMPTOMS: SymptomOption[] = [
  {
    id: "loss-appetite",
    label: "Not Eating or Drinking",
    hint: "Refuses feed or separates from herd",
    iconKey: "appetiteLoss",
  },
  {
    id: "skin-lesions",
    label: "Skin Sores or Lumps",
    hint: "Blisters, scabs, or hair loss",
    iconKey: "skinLesions",
  },
  {
    id: "limping",
    label: "Limping or Swollen Feet",
    hint: "Trouble standing or hoof soreness",
    iconKey: "limping",
  },
  {
    id: "breathing",
    label: "Coughing or Fast Breath",
    hint: "Nasal discharge or noisy breathing",
    iconKey: "breathing",
  },
  {
    id: "fever",
    label: "Fever or Weakness",
    hint: "Hot ears, shivering, or lying down",
    iconKey: "fever",
  },
  {
    id: "digestive",
    label: "Diarrhea or Bloating",
    hint: "Watery droppings or swollen belly",
    iconKey: "digestive",
  },
];

export function getSpeciesForDomain(domain: DomainKind): SpeciesOption[] {
  return domain === "crop" ? CROP_SPECIES : ANIMAL_SPECIES;
}

export function getSymptomsForDomain(domain: DomainKind): SymptomOption[] {
  return domain === "crop" ? CROP_SYMPTOMS : ANIMAL_SYMPTOMS;
}
