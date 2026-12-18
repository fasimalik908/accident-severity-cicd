import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClassProbability, toProbabilityRows } from '../../core/api.models';
import { describeHttpError } from '../../core/http-errors';
import {
  CLASSES,
  DISCLAIMER,
  FEATURES,
  FeatureSpec,
  FeatureValue,
  MODEL_VERSION,
  PredictionPayload,
  SAMPLE_INPUT,
} from '../../feature-schema';
import { PredictionResponse, PredictionService } from '../../prediction.service';

/** Rejects numbers with a fractional part. */
const integerValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value = control.value;
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return Number.isInteger(Number(value)) ? null : { integer: true };
};

function validatorsFor(feature: FeatureSpec): ValidatorFn[] {
  const validators: ValidatorFn[] = [Validators.required];
  if (feature.kind === 'number') {
    if (feature.min !== undefined) validators.push(Validators.min(feature.min));
    if (feature.max !== undefined) validators.push(Validators.max(feature.max));
    if (feature.integer) validators.push(integerValidator);
  }
  return validators;
}

@Component({
  imports: [ReactiveFormsModule, RouterLink],
  selector: 'app-predict',
  styleUrl: './predict.css',
  templateUrl: './predict.html',
})
export class PredictPage {
  private readonly predictionService = inject(PredictionService);

  protected readonly features = FEATURES;
  protected readonly classes = CLASSES;
  protected readonly disclaimer = DISCLAIMER;
  protected readonly schemaVersion = MODEL_VERSION;

  readonly form = new FormGroup<Record<string, FormControl<FeatureValue | null>>>(
    Object.fromEntries(
      FEATURES.map((f) => [f.name, new FormControl<FeatureValue | null>(null, validatorsFor(f))]),
    ),
  );

  protected readonly submitted = signal(false);
  readonly loading = signal(false);
  readonly result = signal<PredictionResponse | null>(null);
  readonly apiError = signal<string | null>(null);

  protected readonly probabilityRows = computed<ClassProbability[]>(() => {
    const r = this.result();
    return r ? toProbabilityRows(r.classes, r.probabilities, r.prediction) : [];
  });

  protected inputId(feature: FeatureSpec): string {
    return 'f-' + feature.name.replace(/[^A-Za-z0-9_-]/g, '_');
  }

  protected showError(feature: FeatureSpec): boolean {
    const control = this.form.controls[feature.name];
    return control.invalid && (control.touched || this.submitted());
  }

  protected errorMessage(feature: FeatureSpec): string {
    const errors = this.form.controls[feature.name].errors;
    if (!errors) return '';
    if (errors['required']) {
      return feature.kind === 'number' ? 'Enter a number.' : 'Choose a value.';
    }
    if (errors['min'] || errors['max']) {
      return `Must be between ${feature.min} and ${feature.max}.`;
    }
    if (errors['integer']) {
      return 'Must be a whole number.';
    }
    return 'Invalid value.';
  }

  protected rangeHint(feature: FeatureSpec): string {
    if (feature.kind !== 'number') return '';
    const range = `${feature.min} to ${feature.max}`;
    return feature.integer ? `${range}, whole number` : range;
  }

  fillSample(): void {
    this.form.patchValue(SAMPLE_INPUT);
    this.form.markAllAsTouched();
    this.apiError.set(null);
  }

  resetForm(): void {
    this.form.reset();
    this.submitted.set(false);
    this.result.set(null);
    this.apiError.set(null);
  }

  /** Converts the form values into the JSON body expected by the API contract. */
  buildPayload(): PredictionPayload {
    const payload: PredictionPayload = {};
    for (const feature of FEATURES) {
      const value = this.form.controls[feature.name].value;
      if (feature.kind === 'number') {
        payload[feature.name] = Number(value);
      } else if (feature.kind === 'boolean') {
        payload[feature.name] = value === true || value === 'true';
      } else {
        payload[feature.name] = String(value);
      }
    }
    return payload;
  }

  submit(): void {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.loading()) {
      return;
    }
    this.loading.set(true);
    this.apiError.set(null);
    this.result.set(null);
    this.predictionService.predict(this.buildPayload()).subscribe({
      next: (response) => {
        this.result.set(response);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.apiError.set(describeHttpError(err));
        this.loading.set(false);
      },
    });
  }
}
