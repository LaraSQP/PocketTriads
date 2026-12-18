// ============================================================
// Drum machine
// ============================================================

const STEPS      = 16;               // one bar of 4/4 in sixteenth notes
const DRUM_NAMES = [ 'Kick', 'Snare', 'Hi-hat', 'Open hat', 'Tom' ];

// One line per drum, in the same order as DRUM_NAMES
// x = hit, - = silence
const ROCK_BEAT = [
	'x-------x-x-----',
	'----x-------x---',
	'x-x-x-x-x-x-x-x-',
	'----------------',
	'----------------'
];

const MIN_BPM = 40;
const MAX_BPM = 220;

// A click on every beat, with a kick to mark the start of the bar
const METRONOME_BEAT = [
	'x---------------',
	'----------------',
	'----------------',
	'----x---x---x---',
	'----------------',
];

// Loudness from 0 to 100, set with the mixer sliders
let noteVolume = 70;
let drumVolume = 70;

// pattern[drum][step] is true where that drum plays
let pattern   = ReadBeat( ROCK_BEAT );
let bpm       = 100;
let isPlaying = false;

const STEP_BUTTONS = [];         // STEP_BUTTONS[drum][step]

// Browser audio objects, created on the first press of Play
let audio          = null;  // the audio engine and its clock
let output         = null;  // volume control that every sound goes through
let noise          = null;  // one second of static, used for snare and hats
let ringingOpenHat = null;  // kept so a closed hat can cut it off
let noteOutput     = null;  // every bass note goes through this, separate from the drums
let walkOutput     = null;  // progression notes only, so Stop can cut them without cutting a clicked note

// Timing
let nextStep       = 0;
let nextStepTime   = 0;           // in seconds on the audio clock
let schedulerTimer = null;
let waitingSteps   = [];    // steps queued for sound but not yet highlighted
let barNumber      = 0;     // bars played since Play, -1 is the count-in bar
let followFrame    = null;  // pending screen update

// Turns the x and - text into true and false
function ReadBeat( lines )
{
	return lines.map( line => [ ...line ].map( character => character === 'x' ) );
}

// Creates the drum names, step buttons and beat numbers
function BuildDrumGrid()
{
	const grid = document.getElementById( 'drum-grid' );

	// Steps 5, 9 and 13 start a new beat and get extra space before them
	const StartsNewBeat = ( step ) => ( step > 0 ) && ( step % 4 === 0 );

	DRUM_NAMES.forEach( ( name, drum ) =>
	{
		const label = document.createElement( 'span' );

		label.textContent = name;

		grid.appendChild( label );

		STEP_BUTTONS[ drum ] = [];

		for( let step = 0; step < STEPS; step++ )
		{
			const button = document.createElement( 'button' );

			button.setAttribute( 'aria-label', `${name} step ${step + 1}` );

			if( StartsNewBeat( step ) === true )
			{
				button.className = 'new-beat';
			}

			button.onclick = () =>
			{
				pattern[ drum ][ step ] = ( pattern[ drum ][ step ] === false );

				ShowPattern();
				MarkChanged();

				// Lets you hear the drum you just added, unless the beat is already playing
				if( ( pattern[ drum ][ step ] === true ) && ( isPlaying === false ) )
				{
					SetUpAudio();
					audio.resume();

					DRUM_SOUNDS[ drum ]( audio.currentTime );
				}
			};

			grid.appendChild( button );

			STEP_BUTTONS[ drum ][ step ] = button;
		}
	} );

	// Empty cell under the drum names, then the beat numbers
	grid.appendChild( document.createElement( 'span' ) );

	for( let step = 0; step < STEPS; step++ )
	{
		const number = document.createElement( 'span' );

		number.className   = ( StartsNewBeat( step ) === true ) ? 'beat-number new-beat' : 'beat-number';
		number.textContent = ( step % 4 === 0 ) ? step / 4 + 1                : '·';

		grid.appendChild( number );
	}
}

// Lights up the buttons that are part of the pattern
function ShowPattern()
{
	STEP_BUTTONS.forEach( ( row, drum ) =>
	{
		row.forEach( ( button, step ) =>
		{
			button.setAttribute( 'aria-pressed', pattern[ drum ][ step ] );
		} );
	} );
}

// Outlines the column being played, pass -1 to clear the outline
function ShowPlayingStep( playingStep )
{
	STEP_BUTTONS.forEach( row =>
	{
		row.forEach( ( button, step ) =>
		{
			button.classList.toggle( 'playing', step === playingStep );
		} );
	} );
}

// ---------- Sound generation ----------
// There are no audio files, every drum is built from tones and static

function CreateOutput()
{
	output            = audio.createGain();
	output.gain.value = drumVolume / 100;
	output.connect( audio.destination );    // destination means the speakers
}

// Browsers only allow sound after a key press or click, so this runs late
function SetUpAudio()
{
	if( audio !== null )
	{
		return;
	}

	audio = new ( window.AudioContext ?? window.webkitAudioContext )();
	CreateOutput();

	noteOutput            = audio.createGain();
	noteOutput.gain.value = noteVolume / 100;
	noteOutput.connect( audio.destination );
	CreateWalkOutput();

	noise         = audio.createBuffer( 1, audio.sampleRate, audio.sampleRate );
	const samples = noise.getChannelData( 0 );
	for( let i = 0; i < samples.length; i++ )
	{
		samples[ i ] = Math.random() * 2 - 1;    // random values between -1 and 1
	}
}

function CreateWalkOutput()
{
	walkOutput = audio.createGain();
	walkOutput.connect( noteOutput );
}

// Puts the mixer levels on the sliders and on the sound, if it has started
function ApplyVolumes()
{
	document.getElementById( 'note-volume' ).value = noteVolume;
	document.getElementById( 'drum-volume' ).value = drumVolume;

	if( audio !== null )
	{
		output.gain.value     = drumVolume / 100;
		noteOutput.gain.value = noteVolume / 100;
	}
}

// A volume control that starts loud and fades to almost nothing
// This fade is what makes a sound feel like a hit
function FadingVolume( time, level, duration )
{
	const volume = audio.createGain();
	volume.gain.setValueAtTime( level, time );
	volume.gain.exponentialRampToValueAtTime( 0.001, time + duration );    // this ramp cannot reach zero
	volume.connect( output );
	return volume;
}

// A tone that slides down in pitch, used for kick, tom and part of the snare
function PlayTone( { time, startPitch, endPitch, duration, level, wave = 'sine' } )
{
	const tone = audio.createOscillator();
	tone.type  = wave;
	tone.frequency.setValueAtTime( startPitch, time );
	tone.frequency.exponentialRampToValueAtTime( endPitch, time + duration );
	tone.connect( FadingVolume( time, level, duration ) );
	tone.start( time );
	tone.stop( time + duration );
}

// A burst of static with the low frequencies removed, used for snare and hats
// Returns its volume control so the sound can be cut short
function PlayNoise( { time, lowestPitch, duration, level } )
{
	const source  = audio.createBufferSource();
	source.buffer = noise;

	const filter           = audio.createBiquadFilter();
	filter.type            = 'highpass';
	filter.frequency.value = lowestPitch;

	const volume = FadingVolume( time, level, duration );
	source.connect( filter );
	filter.connect( volume );

	source.start( time );
	source.stop( time + duration );
	return volume;
}

// On a real drum kit, closing the hi-hat silences the open sound
function CutOpenHat( time )
{
	if( ringingOpenHat !== null )
	{
		ringingOpenHat.gain.cancelScheduledValues( time );
		ringingOpenHat.gain.setTargetAtTime( 0, time, 0.01 );    // very fast fade
		ringingOpenHat = null;
	}
}

// One function per drum, in the same order as DRUM_NAMES
// Pitches are in Hz and durations in seconds, change them to reshape a sound
const DRUM_SOUNDS = [
	// Kick
	( time ) =>
	{
		PlayTone( { time, startPitch: 150, endPitch: 45, duration: 0.35, level: 1 } );
	},
	// Snare
	( time ) =>
	{
		PlayNoise( { time, lowestPitch : 1500, duration: 0.18, level: 0.6 } );
		PlayTone( { time, startPitch   : 220, endPitch: 160, duration: 0.1, level: 0.4, wave: 'triangle' } );
	},
	// Hi-hat
	( time ) =>
	{
		CutOpenHat( time );
		PlayNoise( { time, lowestPitch: 7000, duration: 0.05, level: 0.35 } );
	},
	// Open hat
	( time ) =>
	{
		CutOpenHat( time );
		ringingOpenHat = PlayNoise( { time, lowestPitch: 6500, duration: 0.4, level: 0.3 } );
	},
	// Tom
	( time ) =>
	{
		PlayTone( { time, startPitch: 190, endPitch: 90, duration: 0.3, level: 0.7 } );
	}
];

// A bass note, heard now when a marker is clicked or booked for later by a progression
function PlayNote( pitch, startTime, length = 1.4, destination )
{
	SetUpAudio();
	audio.resume();

	const time      = startTime ?? audio.currentTime;
	const frequency = 440 * Math.pow( 2, ( pitch - 69 ) / 12 );    // pitch 69 is the A at 440 Hz

	// Starts silent, jumps up fast like a plucked string, then dies away
	const volume = audio.createGain();
	volume.gain.setValueAtTime( 0.001, time );
	volume.gain.exponentialRampToValueAtTime( 0.6, time + 0.01 );
	volume.gain.exponentialRampToValueAtTime( 0.001, time + length );
	volume.connect( destination ?? noteOutput );

	// Removes the harsh top end
	const filter           = audio.createBiquadFilter();
	filter.type            = 'lowpass';
	filter.frequency.value = 900;
	filter.connect( volume );

	// The sawtooth adds overtones, which small speakers need to make low notes audible
	// The sine adds the deep fundamental
	for( const wave of [ 'sawtooth', 'sine' ] )
	{
		const tone           = audio.createOscillator();
		tone.type            = wave;
		tone.frequency.value = frequency;
		tone.connect( filter );
		tone.start( time );
		tone.stop( time + length );
	}
}

// ---------- Timing ----------

// Browser timers are not precise enough to keep a steady beat
// So this runs often and books the sounds due in the next 120 ms on the audio clock, which is precise
function ScheduleSounds()
{
	// After a dialog box or a sleeping tab, carry on from now instead of rushing to catch up
	if( nextStepTime < audio.currentTime )
	{
		nextStepTime = audio.currentTime + 0.05;
	}

	while( nextStepTime < audio.currentTime + 0.12 )
	{
		DRUM_SOUNDS.forEach( ( PlayDrum, drum ) =>
		{
			if( pattern[ drum ][ nextStep ] === true )
			{
				PlayDrum( nextStepTime );
			}
		} );

		const sounding = WalkNote( nextStep, barNumber, nextStepTime );
		waitingSteps.push( { step: nextStep, time: nextStepTime, bar: barNumber, sounding } );

		nextStepTime += 60 / bpm / 4;         // length of a sixteenth note in seconds
		nextStep      = ( nextStep + 1 ) % STEPS;  // back to 0 after the last step

		if( nextStep !== 0 )
		{
			continue;
		}
		barNumber++;

		// Without Loop, a progression ends after one pass
		const isFinished = ( playPlan !== null ) && ( isLooping === false ) && ( barNumber > 0 ) && ( barNumber % playPlan.totalBars === 0 );
		if( isFinished === true )
		{
			waitingSteps.push( { time: nextStepTime, isEnd: true } );
			clearInterval( schedulerTimer );
			return;
		}
	}
}

// Moves the outline when each booked step is actually heard
function FollowPlayback()
{
	if( isPlaying === false )
	{
		return;
	}

	while( ( waitingSteps.length > 0 ) && ( waitingSteps[ 0 ].time <= audio.currentTime ) )
	{
		const { step, bar, isEnd, sounding } = waitingSteps.shift();
		if( isEnd === true )
		{
			TogglePlay();
			return;
		}
		ShowPlayingStep( step );
		FollowProgression( step, bar );
		// Lights change with the beat, after the neck has been redrawn for a new chord
		if( step % 4 === 0 )
		{
			LightNote( sounding );
		}
	}

	followFrame = requestAnimationFrame( FollowPlayback );    // check again on the next screen refresh
}

function StartDrums()
{
	SetUpAudio();
	audio.resume();    // browsers may pause audio until asked

	isPlaying    = true;
	nextStep     = 0;
	waitingSteps = [];
	nextStepTime = audio.currentTime + 0.05;    // tiny head start so beat 1 is not clipped

	// A progression gets one bar of count-in before its first chord
	barNumber = ( StartProgression() === true ) ? -1 : 0;

	schedulerTimer = setInterval( ScheduleSounds, 25 );    // every 25 ms
	ScheduleSounds();
	FollowPlayback();
}

function StopDrums()
{
	isPlaying = false;
	clearInterval( schedulerTimer );
	cancelAnimationFrame( followFrame );
	ShowPlayingStep( -1 );
	StopProgression();

	// Sounds already booked would still play, so unplug them and start a fresh output
	output.disconnect();
	CreateOutput();
	ringingOpenHat = null;

	// The same for the booked progression notes
	walkOutput.disconnect();
	CreateWalkOutput();
}

function TogglePlay()
{
	if( isPlaying === true )
	{
		StopDrums();
	}
	else
	{
		StartDrums();
	}

	const button     = document.getElementById( 'play-button' );
	button.innerHTML = ( isPlaying === true ) ? `${IconHtml( 'debug-stop' )}Stop` : `${IconHtml( 'play' )}Play`;
	button.setAttribute( 'aria-pressed', isPlaying );
}

// Sets the tempo and keeps the number box and slider in step
// The slider can only show multiples of 5, the number box shows the exact value
function SetBpm( value )
{
	const rounded     = Math.round( value );
	const isMissing   = ( Number.isNaN( rounded ) === true ) || ( rounded === 0 );
	const wholeNumber = ( isMissing === true ) ? 100 : rounded;    // 100 if the box was left empty
	bpm               = Math.min( MAX_BPM, Math.max( MIN_BPM, wholeNumber ) );

	document.getElementById( 'bpm-input' ).value  = bpm;
	document.getElementById( 'bpm-slider' ).value = bpm;
	SaveSettings();
}
