// ============================================================
// Music basics
// ============================================================

// Notes are numbered 0 to 11, starting at C
// The same number can be spelled with a sharp or a flat
const SHARP_NAMES = [ 'C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B' ];
const FLAT_NAMES  = [ 'C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B' ];

// Strings are numbered from the lowest: 0 = E, 1 = A, 2 = D, 3 = G
const STRING_NAMES = [ 'E', 'A', 'D', 'G' ];
const OPEN_NOTES   = [ 4, 9, 2, 7 ];    // note number of each open string
const LAST_FRET    = 22;

// Distance above the root, counted in semitones (one fret = one semitone)
const MAJOR_THIRD = 4;
const MINOR_THIRD = 3;
const FIFTH       = 7;

// What is currently selected on the page
let rootNote       = 0;            // 0 = C
let thirdSize      = MAJOR_THIRD;  // decides major or minor
let noteNames      = SHARP_NAMES;
let showShapeLines = true;
let shapeStart     = null;             // where the shape begins, as { string, fret }

// A pitch is a note in a particular octave, numbered the same way MIDI does it
const OPEN_PITCHES = [ 28, 33, 38, 43 ];    // E1, A1, D2, G2

// What the neck is showing
let view         = 'triads';  // 'triads', 'notes' or 'pitches'
let stringCount  = 0;         // pitches view filter, 0 means off
let pinnedPitch  = null;      // pitch kept highlighted by a click
let hoveredPitch = null;      // pitch under the mouse

function PitchAt( string, fret )
{
	return OPEN_PITCHES[ string ] + fret;
}

// Note name followed by the octave number, such as G2
function PitchName( pitch )
{
	return noteNames[ pitch % 12 ] + ( Math.floor( pitch / 12 ) - 1 );
}

// Every place on the neck that sounds this pitch
function PlacesFor( pitch )
{
	const places = [];

	for( let string = 0; string < 4; string++ )
	{
		const fret = pitch - OPEN_PITCHES[ string ];
		if( ( fret >= 0 ) && ( fret <= LAST_FRET ) )
		{
			places.push( { string, fret } );
		}
	}

	return places;
}

// Which note sounds at this string and fret
// The % 12 wraps around to 0 after B
function NoteAt( string, fret )
{
	return ( OPEN_NOTES[ string ] + fret ) % 12;
}

// The three notes of a chord: root, third, fifth
function ChordNotes( root = rootNote, third = thirdSize )
{
	return [ 0, third, FIFTH ].map( interval => ( root + interval ) % 12 );
}

// Finds where to play root, third and fifth, starting from a given root
// Usual major shape: third on the next string 1 fret lower, fifth on the next string 2 frets higher
// Usual minor shape: third on the next string 2 frets lower, fifth same as major
// Returns three positions, or null if the shape does not fit on the neck
function FindShape( start, thirdInterval = thirdSize )
{
	const { string, fret } = start;

	// The G string has no higher string to move to
	if( string === 3 )
	{
		return null;
	}

	const fretsBack = ( thirdInterval === MAJOR_THIRD ) ? 1 : 2;

	let third;
	if( fret >= fretsBack )
	{
		third = { string: string + 1, fret: fret - fretsBack };
	}
	else
	{
		// Too close to the nut to reach back, so go up the same string instead
		third = { string: string, fret: fret + thirdInterval };
	}

	const fifth = { string: string + 1, fret: fret + 2 };

	if( fifth.fret > LAST_FRET )
	{
		return null;
	}

	return [ start, third, fifth ];
}

// The lowest place on the E or A string to start a shape for the selected root
function LowestShapeStart()
{
	let lowest = null;

	for( const string of [ 0, 1 ] )
	{
		for( let fret = 0; fret <= LAST_FRET; fret++ )
		{
			const isRoot  = NoteAt( string, fret ) === rootNote;
			const isLower = ( lowest === null ) || ( fret < lowest.fret );

			if( ( isRoot === true ) && ( isLower === true ) )
			{
				lowest = { string, fret };
			}
		}
	}

	return lowest;
}
